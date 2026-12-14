/**
 * App-side covenant action flows (add-app-side-tx task 3.2).
 *
 * Every user-driven covenant action now runs entirely in the app, with the app
 * building what the wallet signs:
 *
 *   read the covenant UTXOs from Electrum-over-WSS
 *     → plan the action (shared `plan*`)
 *     → build the unsigned tx (shared `buildAction`; fee 1 sat/byte, CashScript
 *       change decision)
 *     → the wallet signs (WizardConnect, `inputPaths` from the builder)
 *     → broadcast over the same Electrum WebSocket.
 *
 * No `prepare/*` round-trip, no server-side signer, no server fee estimate.
 * `modify`/`migrate` stay **two-signature**: the app builds the tx with **both
 * parties' presence inputs**, this party signs, and the counterparty still signs
 * before the tx is broadcast (the txserver's mutual-consent relay/proposal surface
 * remains the coordination point, not the builder). `runTokenAction` returns the
 * partially-signed hex for those two and never broadcasts them alone.
 */
import {
  buildAction,
  COVENANT_SATS,
  covenantLock,
  displayFunds,
  planCancel,
  planFund,
  planMigrate,
  planModify,
  planPull,
  planReactivate,
  planSetPkh,
  planWithdraw,
  readCovenant,
  toInternalCategory,
  type ActionPlan,
  type CovenantView,
  type SpendInput,
  type SubscriptionState,
  type UnsignedActionTx,
  type UtxoLike,
} from "shared";
import type { DerivedAddress } from "@/components/wallet-provider";
import type { WalletUtxo } from "@/lib/txserver";
import type { ElectrumChain } from "@/lib/electrum";
import { binToHex, hashTransactionUiOrder, hexToBin } from "@bitauth/libauth";
import { assertSigned, inputPathsFor, toCovenantUtxo, toSpendInput } from "@/lib/actions";

/** What the covenant actions need from the wallet (WizardConnect + signer). */
export interface ActionWallet {
  /** The party's derived receive addresses (pkh → HD index). */
  addresses: DerivedAddress[];
  /** Sign a built tx and return the signed hex (the wallet does not broadcast). */
  sign: (request: {
    unsignedHex: string;
    sourceOutputs: unknown[];
    inputPaths: Array<[number, "receive", number]>;
    userPrompt: string;
  }) => Promise<string>;
}

export interface ActionContext {
  chain: Pick<ElectrumChain, "listUnspent" | "broadcast">;
  wallet: ActionWallet;
  /** Unix seconds "now" (becomes the tx nLockTime). */
  now: number;
}

/** A user-selectable covenant action. */
export type UserAction =
  | "fund"
  | "withdraw"
  | "reactivate"
  | "modify"
  | "migrate";

/** The two-signature actions: both parties' presence inputs are in the tx. */
const MUTUAL: ReadonlySet<UserAction> = new Set(["modify", "migrate"]);

export interface ActionRequest {
  stateCategory: string;
  /** The subscription's funds category (display order) — token subs. */
  fundsCategory: string;
  action: UserAction;
  /**
   * The caller's wallet UTXOs to pay with:
   *  - `fund` / `reactivate`: funds-category token UTXOs (the top-up/fresh period);
   *  - `withdraw`: a plain BCH UTXO for the supporter's presence input;
   *  - `modify`: a plain BCH UTXO (this party's presence input, which pays the fee);
   *  - `migrate`: new-category token UTXOs (the swap funding) + a plain BCH UTXO
   *    (this party's presence input).
   * The **fee** comes from a wallet BCH UTXO (the last entry, or the first plain
   * BCH input). No server key is involved.
   */
  walletUtxos: WalletUtxo[];
  userPrompt?: string;
  /** `modify`: the new `amountNext` (base units) / `periodNext` (seconds). */
  terms?: { amountNext: bigint; periodNext: number };
  /** `modify`: the other party's presence UTXO (builds the two-signature tx). */
  counterpartyInput?: CounterpartyPresence;
  /** `migrate`: the new funds category (hex, display order) + new terms. */
  migrate?: { newFundsCategory: string; newAmount: bigint; newAmountNext: bigint };
}

/** The other party's presence UTXO (P2PKH) for a two-signature tx. */
export interface CounterpartyPresence {
  txid: string;
  vout: number;
  /** The P2PKH locking bytecode hex (`76a914…88ac`). */
  lockingBytecode: string;
  /** Funded at least `COVENANT_SATS`; the value is part of the sig hash. */
  satoshis?: bigint;
}

export interface ActionResult {
  /**
   * The broadcast txid, or `null` when a **two-signature** tx was built and only
   * this party's inputs are signed yet: the counterparty still signs
   * `signedHex`, then whatever relays it broadcasts it.
   */
  txid: string | null;
  /** A fully-signed tx this party built and signed but did not broadcast. */
  signedHex?: string;
  /** The state written back (token subs). */
  nextState: SubscriptionState;
  /** The escrow after the action, when the action changes it. */
  escrow?: bigint;
  /** The fee paid (sats). */
  fee: bigint;
}

/**
 * Run a user-driven covenant action end to end (build → sign → broadcast).
 *
 * The covenant UTXOs come from our Electrum server (never the txserver); the
 * caller's inputs are their own wallet UTXOs. The builder is the same one the
 * txserver uses, so the tx is byte-identical to a server-built one for the same
 * inputs (parity test in `packages/shared`).
 */
export async function runTokenAction(
  context: ActionContext,
  request: ActionRequest,
): Promise<ActionResult> {
  const lock = covenantLock(request.stateCategory);
  const chainUtxos = await context.chain.listUnspent(lock);
  const view = readCovenant(
    chainUtxos.map((utxo) => toCovenantUtxo(utxo, lock)),
    request.stateCategory,
  );
  // Guard against a funds-category mismatch (a stale UI or a wrong plan link).
  if (displayFunds(view.state) !== request.fundsCategory.toLowerCase()) {
    throw new Error("This subscription's token category changed; refresh the page.");
  }

  const { plan, tokenInputs, presenceInput } = planForAction(view, request, context.now);
  const counterparty = MUTUAL.has(request.action)
    ? toCounterpartySpendInput(request.counterpartyInput, request.action)
    : undefined;
  const change = selectFeeInput(request.walletUtxos, tokenInputs, presenceInput);
  const inputs: SpendInput[] = [
    ...tokenInputs.map(toSpendInput),
    ...(presenceInput === undefined ? [] : [toSpendInput(presenceInput)]),
    ...(counterparty === undefined ? [] : [counterparty]),
  ];

  const built = buildAction({
    plan,
    stateCategory: request.stateCategory,
    provider: unreadableProvider(),
    inputs,
    // Two-signature actions: this party's presence input pays the fee.
    change: toSpendInput(change ?? presenceInput ?? changeRequired()),
  });

  const signedHex = await context.wallet.sign({
    unsignedHex: built.unsignedHex,
    sourceOutputs: built.sourceOutputs,
    inputPaths: inputPathsFor(built, context.wallet.addresses),
    userPrompt: request.userPrompt ?? promptFor(request.action),
  });
  assertSigned(signedHex);

  // Two-signature actions finish at the counterparty (they sign, then relay the
  // broadcast); this party never broadcasts alone.
  const mutual = MUTUAL.has(request.action);
  let txid: string | null = null;
  if (!mutual) {
    const broadcastTxid = await context.chain.broadcast(signedHex);
    // A buggy/hostile chain bridge could return a valid-looking but different
    // txid. The txid is the hash of the *signed* bytes (BCH has no wtxid).
    const expectedTxid = binToHex(hashTransactionUiOrder(hexToBin(signedHex)));
    if (broadcastTxid !== expectedTxid) {
      throw new Error(`broadcast txid ${broadcastTxid} does not match the signed transaction ${expectedTxid}`);
    }
    txid = broadcastTxid;
  }

  return {
    ...(mutual ? { txid: null, signedHex } : { txid }),
    nextState: (plan.nextState as SubscriptionState | undefined) ?? view.state,
    ...(plan.escrow === undefined ? {} : { escrow: plan.escrow }),
    fee: built.fee,
  };
}

/**
 * Map the counterparty's presence UTXO to the builder's input shape. Its lock
 * must be P2PKH (the covenant's `isPresent` and the signer both require it).
 */
function toCounterpartySpendInput(
  input: CounterpartyPresence | undefined,
  action: UserAction,
): SpendInput {
  if (input === undefined) {
    throw new Error(`A ${action} needs the other party's presence input (mutual consent).`);
  }
  if (!/^76a914[0-9a-f]{40}88ac$/i.test(input.lockingBytecode)) {
    throw new Error("The other party's presence input must be P2PKH.");
  }
  return {
    txid: input.txid,
    vout: input.vout,
    satoshis: input.satoshis ?? COVENANT_SATS,
    lockingBytecode: input.lockingBytecode.toLowerCase(),
  };
}

/** Plan the action from the decoded covenant + the request. */
function planForAction(
  view: CovenantView,
  request: ActionRequest,
  now: number,
): { plan: ActionPlan; tokenInputs: WalletUtxo[]; presenceInput?: WalletUtxo } {
  switch (request.action) {
    case "fund": {
      const funding = selectTokenWalletInputs(request.walletUtxos, request.fundsCategory);
      if (funding.length === 0) {
        throw new Error("Your wallet holds no matching token to top up with.");
      }
      return { plan: planFund(view, now, funding.map(toSpendInput)), tokenInputs: funding };
    }
    case "reactivate": {
      const funding = selectTokenWalletInputs(
        request.walletUtxos,
        request.fundsCategory,
        view.state.amountNext,
      );
      if (funding.length === 0) {
        throw new Error("Your wallet holds no matching token for the fresh period.");
      }
      return {
        plan: planReactivate(view, now, funding.map(toSpendInput)),
        tokenInputs: funding,
      };
    }
    case "withdraw": {
      const presence = request.walletUtxos.find(
        (utxo) => utxo.token === undefined || utxo.token === null,
      );
      if (presence === undefined) {
        throw new Error("Your wallet holds no BCH to pay the presence input.");
      }
      return { plan: planWithdraw(view, now), tokenInputs: [], presenceInput: presence };
    }
    case "modify": {
      if (request.terms === undefined) {
        throw new Error("A modify needs the proposed terms.");
      }
      const presence = requirePresence(request);
      return { plan: planModify(view, now, request.terms), tokenInputs: [], presenceInput: presence };
    }
    case "migrate": {
      if (request.migrate === undefined) {
        throw new Error("A migrate needs the new funds category and terms.");
      }
      const funding = selectTokenWalletInputs(request.walletUtxos, request.migrate.newFundsCategory);
      if (funding.length === 0) {
        throw new Error("Your wallet holds no matching token to fund the new category.");
      }
      const presence = requirePresence(request);
      return {
        plan: planMigrate(
          view,
          now,
          request.migrate,
          funding.map(toSpendInput),
        ),
        tokenInputs: funding,
        presenceInput: presence,
      };
    }
    default:
      throw new Error(`Unsupported action: ${String(request.action)}`);
  }
}

/** The caller's presence UTXO (a plain BCH input; it pays the fee). */
function requirePresence(request: ActionRequest): WalletUtxo {
  const presence = request.walletUtxos.find(
    (utxo) => utxo.token === undefined || utxo.token === null,
  );
  if (presence === undefined) {
    throw new Error("Your wallet holds no BCH to pay the presence input.");
  }
  return presence;
}

/** The token wallet UTXOs of a category, accumulating to at least `minAmount`. */
function selectTokenWalletInputs(
  utxos: WalletUtxo[],
  category: string,
  minAmount = 1n,
): WalletUtxo[] {
  const wanted = category.toLowerCase();
  const picked: WalletUtxo[] = [];
  let total = 0n;
  for (const utxo of utxos) {
    if (utxo.token === undefined || utxo.token === null) continue;
    if (utxo.token.category.toLowerCase() !== wanted) continue;
    picked.push(utxo);
    total += BigInt(utxo.token.amount);
    if (total >= minAmount) return picked;
  }
  return total >= minAmount ? picked : [];
}

/**
 * The wallet UTXO that pays the network fee (a plain BCH input). When this
 * party's presence input is the only plain input (the two-signature actions), it
 * pays the fee itself — the initiator is the fee payer.
 */
function selectFeeInput(
  utxos: WalletUtxo[],
  tokenInputs: WalletUtxo[],
  presenceInput?: WalletUtxo,
): WalletUtxo | undefined {
  // Compare by outpoint (txid:vout), not object identity — a copied/wrapped
  // WalletUtxo would otherwise be re-added and double-spend the same UTXO.
  const outpoint = (u: WalletUtxo): string => `${u.txid}:${u.vout}`;
  const spent = new Set(
    [...tokenInputs, ...(presenceInput === undefined ? [] : [presenceInput])].map(outpoint),
  );
  return utxos.find(
    (utxo) => !spent.has(outpoint(utxo)) && (utxo.token === undefined || utxo.token === null),
  );
}

/** Fail loudly when no input at all can pay the fee. */
function changeRequired(): never {
  throw new Error("Your wallet holds no BCH to pay the network fee.");
}

function promptFor(action: UserAction): string {
  if (action === "fund") return "Top up subscription";
  if (action === "withdraw") return "Withdraw from subscription";
  if (action === "modify") return "Accept new subscription terms";
  if (action === "migrate") return "Migrate subscription to the new asset";
  return "Reactivate subscription";
}

/**
 * The shared builder is data-free (the caller supplies every UTXO), so the
 * provider argument is never read. It fails loudly if that ever changes.
 */
function unreadableProvider(): never {
  return {
    getUtxosForLockingBytecode: () => {
      throw new Error("the shared builder must not read the network provider");
    },
  } as never;
}

/** Re-exported so callers building custom flows share the plan. */
export {
  planCancel,
  planFund,
  planMigrate,
  planModify,
  planPull,
  planReactivate,
  planSetPkh,
  planWithdraw,
  readCovenant,
  toInternalCategory,
  type SpendInput,
  type UnsignedActionTx,
  type UtxoLike,
};
