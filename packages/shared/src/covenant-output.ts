/**
 * Shared covenant tx builder (add-app-side-tx task 1.1, design.md § D1).
 *
 * This module is the **single source of truth for how a covenant action becomes
 * a transaction**. The web app and the txserver both call it; neither keeps its
 * own copy of the output layout, the settlement wiring, the fee estimate or the
 * change decision.
 *
 * Responsibilities:
 *  - decode the covenant's current state from its UTXOs (`readCovenant`,
 *    `readOracleCovenant`);
 *  - plan the exact outputs and covenant unlocks for every action
 *    (`planPull`, `planWithdraw`, `planReactivate`, `planFund`, `planModify`,
 *    `planMigrate`, `planCancel`, `planSetPkh`, plus the oracle `withdraw` /
 *    `reactivate` / `modify` / `migrate`);
 *  - assemble the final unsigned transaction over CashScript's
 *    `TransactionBuilder` — including `addBchChangeOutputIfNeeded({ to, feeRate })`,
 *    the one-step change/dust decision both paths share (design.md
 *    add-app-side-tx § Fee; `FEE_RATE` = 1 sat/byte);
 *  - expose the WizardConnect shapes (`signableInputs`, `sourceOutputs`).
 *
 * ## Presence inputs
 *
 * Presence-gated actions are authorized by a party's **presence** (`isPresent`,
 * a P2PKH locking-bytecode check), not a signature. The caller supplies the
 * party's P2PKH UTXO; it is added as a correctly-sized 107-byte placeholder and
 * reported in `signableInputs` so the wallet (or, for autonomous server actions,
 * the server's own key) signs a real one. The placeholder size is what the fee
 * estimate relies on: 107 bytes is the worst case, so a signed tx never
 * under-pays.
 *
 * ## Who pays the fee
 *
 * The **change input** pays the fee and receives the BCH change. For an app tx
 * it is a wallet UTXO; for a server tx it is the platform service UTXO. The
 * builder is agnostic — the caller names it.
 */
import {
  binToHex,
  CashAddressNetworkPrefix,
  CashAddressType,
  encodeCashAddress,
  hexToBin,
  sha256,
  type Output as LibauthOutput,
} from '@bitauth/libauth';
import {
  Contract,
  TransactionBuilder,
  type NetworkProvider,
  type Output,
  type Unlocker,
} from 'cashscript';
import artifact from 'contracts/artifacts/token-subscription.artifact.js';
import oracleArtifact from 'contracts/artifacts/oracle-subscription.artifact.js';
import {
  decodeCommitment,
  encodeCommitment,
  perPeriodFee,
  settle,
  SEED,
  type Settlement,
  type SubscriptionState,
} from './commitment.js';
import * as oracle from './oracle.js';
import { covenantLockingBytecode, reverseCategory, toInternalCategory } from './escrow.js';
import { FEE_RATE } from './fee.js';

/** Satoshis parked on each covenant UTXO (token dust limit is 1000; 20 000 is the platform floor). */
export const COVENANT_SATS = 20_000n;

/** The required unlocking-bytecode size for a P2PKH placeholder (DER sig + sighash + pubkey). */
export const P2PKH_UNLOCK_SIZE = 107;

/** Internal ↔ display category order (its own inverse); re-exported from `./escrow`. */
export { toInternalCategory } from './escrow.js';

/** The token covenant's P2SH32 locking bytecode for `stateCategory` (display order in). */
export function covenantLock(stateCategory: string): string {
  return covenantLockingBytecode(toInternalCategory(stateCategory), artifact.bytecode);
}

/** The oracle covenant's P2SH32 locking bytecode for `stateCategory` (display order in). */
export function oracleCovenantLock(stateCategory: string): string {
  return covenantLockingBytecode(toInternalCategory(stateCategory), oracleArtifact.bytecode);
}

/** A P2PKH locking bytecode (`76a914<pkh>88ac`) for a 20-byte pkh. */
export function p2pkhLock(pkh: Uint8Array | string): Uint8Array {
  const bytes = typeof pkh === 'string' ? hexToBin(pkh) : pkh;
  if (bytes.length !== 20) throw new Error('p2pkhLock: pkh must be 20 bytes');
  return Uint8Array.from([0x76, 0xa9, 0x14, ...bytes, 0x88, 0xac]);
}

/** A covenant-address UTXO as Electrum reports it. Categories are **display** order. */
export interface UtxoLike {
  txid: string;
  vout: number;
  satoshis: bigint;
  /** The UTXO's locking bytecode hex (checked against the covenant lock when present). */
  lockingBytecode?: string;
  token?: {
    category: string;
    amount: bigint;
    nft?: { capability: 'none' | 'mutable' | 'minting'; commitment: string };
  };
}

/** The decoded token covenant: the state NFT UTXO, the co-created escrow, the state. */
export interface CovenantView {
  stateUtxo: UtxoLike;
  escrowUtxo: UtxoLike;
  state: SubscriptionState;
  stateCategory: string;
}

/** The decoded oracle covenant (a single UTXO: state NFT + balance). */
export interface OracleCovenantView {
  stateUtxo: UtxoLike;
  state: oracle.OracleState;
  stateCategory: string;
}

/**
 * Find + decode the token covenant's state NFT and co-created escrow.
 *
 * The escrow is the funds-category UTXO **co-created with the state NFT** (same
 * txid), locked to the covenant. A same-txid output locked elsewhere, or a state
 * NFT not locked to `f(stateCategory)`, is rejected (design.md § Escrow
 * identity) — fail closed rather than derive from a look-alike.
 */
export function readCovenant(utxos: readonly UtxoLike[], stateCategory: string): CovenantView {
  const lock = covenantLock(stateCategory);
  const stateUtxo = findStateUtxo(utxos, stateCategory, lock);
  const state = decodeCommitment(hexToBin(stateUtxo.token!.nft!.commitment));
  // The commitment holds the funds category in **internal** order; Electrum
  // reports categories in **display** order.
  const fundsCategory = reverseCategory(binToHex(state.fundsCategory));
  const escrowUtxo = utxos.find(
    (u) =>
      u.token !== undefined &&
      u.token.nft === undefined &&
      sameCategory(u.token.category, fundsCategory) &&
      u.txid === stateUtxo.txid &&
      (u.lockingBytecode === undefined || u.lockingBytecode === lock),
  );
  if (escrowUtxo === undefined) {
    throw new Error(`covenant: no co-created escrow for ${stateCategory}`);
  }
  return { stateUtxo, escrowUtxo, state, stateCategory };
}

/** Find + decode the oracle covenant's single UTXO. */
export function readOracleCovenant(
  utxos: readonly UtxoLike[],
  stateCategory: string,
): OracleCovenantView {
  const lock = oracleCovenantLock(stateCategory);
  const stateUtxo = findStateUtxo(utxos, stateCategory, lock);
  return {
    stateUtxo,
    state: oracle.decodeCommitment(hexToBin(stateUtxo.token!.nft!.commitment)),
    stateCategory,
  };
}

function findStateUtxo(utxos: readonly UtxoLike[], stateCategory: string, lock: string): UtxoLike {
  const stateUtxo = utxos.find(
    (u) =>
      u.token !== undefined &&
      sameCategory(u.token.category, stateCategory) &&
      u.token.nft !== undefined,
  );
  if (stateUtxo === undefined) {
    throw new Error(`covenant: no state UTXO for ${stateCategory}`);
  }
  if (stateUtxo.lockingBytecode !== undefined && stateUtxo.lockingBytecode !== lock) {
    throw new Error(`covenant: the state NFT of ${stateCategory} is not locked to the covenant`);
  }
  return stateUtxo;
}

function sameCategory(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

// ---------------------------------------------------------------------------
// Caller-supplied inputs and the signer shapes
// ---------------------------------------------------------------------------

/** A caller-supplied input (a party presence UTXO, a funding UTXO or a stray). */
export interface SpendInput {
  txid: string;
  vout: number;
  satoshis: bigint;
  /** The input's P2PKH locking bytecode hex. */
  lockingBytecode: string;
  /** Display category + amount, when the input carries a fungible token. */
  token?: { category: string; amount: bigint };
}

/** A spending input the signer must sign (the wallet maps it to a receive path). */
export interface SignableInput {
  /** The input's index in the built tx. */
  index: number;
  /** The input's P2PKH locking bytecode hex. */
  lockingBytecode: string;
  /** The input's satoshis (decimal string). */
  satoshis: string;
  /** The input's cashaddr (informational; the wallet maps by pkh). */
  address: string;
  /** The input's token, when it carries one (the signing serialization commits to it). */
  token?: { category: string; amount: string };
}

/** A source output as WizardConnect's `signTransaction` expects it (positional, one per input). */
export interface SourceOutput {
  outpointTransactionHash: string;
  outpointIndex: number;
  unlockingBytecode: string;
  valueSatoshis: string;
  token?: {
    category: string;
    amount: string;
    nft?: { capability: 'none' | 'mutable' | 'minting'; commitment: string };
  };
}

/**
 * The encoded unsigned tx plus the inputs/sources a signer needs.
 */
export interface UnsignedActionTx {
  /** Unsigned tx hex. Placeholders stand in for the signable inputs — not broadcastable. */
  unsignedHex: string;
  /** The txid the transaction will have once broadcast. */
  txid: string;
  /** The caller inputs the wallet must sign, in tx order. */
  signableInputs: SignableInput[];
  /** One source output per tx input, in tx order (WizardConnect). */
  sourceOutputs: SourceOutput[];
  /** The fee paid (all inputs − all outputs). */
  fee: bigint;
}

/**
 * A caller input the signer must sign, in tx order.
 *
 * The shared builder leaves a 107-byte placeholder for every caller input; the
 * change input is the fee payer (the wallet's, or the platform's for autonomous
 * server actions). Each placeholder is reported with its index, P2PKH lock and
 * value so the signer can fill it in.
 */
export interface SignableInput {
  /** The input's index in the built tx. */
  index: number;
  /** The input's P2PKH locking bytecode hex. */
  lockingBytecode: string;
  /** The input's satoshis (decimal string). */
  satoshis: string;
  /** The input's cashaddr (informational; the wallet maps by pkh). */
  address: string;
  /** The input's token, when it carries one (the signing serialization commits to it). */
  token?: { category: string; amount: string };
}

// ---------------------------------------------------------------------------
// Settlement planning — the exact covenant spends + outputs per action
// ---------------------------------------------------------------------------

/**
 * The shared builder renders every token output as a raw **locking bytecode**.
 * This adapter converts the builder's outputs to libauth's token `Output` shape
 * (the shape a script/VM evaluation needs, and the shape CashScript's
 * `addOutputs` accepts when its `to` is a bytecode).
 */
export function toLibauthOutputs(outputs: readonly Output[]): LibauthOutput[] {
  return outputs.map((output) => ({
    lockingBytecode: typeof output.to === 'string' ? hexToBin(output.to) : output.to,
    valueSatoshis: output.amount,
    ...(output.token === undefined
      ? {}
      : {
          token: {
            category: hexToBin(output.token.category),
            amount: output.token.amount,
            ...(output.token.nft === undefined
              ? {}
              : {
                  nft: {
                    capability: output.token.nft.capability,
                    commitment: hexToBin(output.token.nft.commitment),
                  },
                }),
          },
        }),
  }));
}

/** The covenant unlock functions the builder knows how to name. */
export type UnlockName =
  | 'pull'
  | 'withdraw'
  | 'reactivate'
  | 'fund'
  | 'modify'
  | 'migrate'
  | 'cancel'
  | 'setPkh';

/** One planned covenant input: the UTXO and the unlocker name + args. */
export interface CovenantSpend {
  utxo: UtxoLike;
  name: UnlockName;
  args?: unknown[];
}

/** What an action plan hands the assembler. */
export interface ActionPlan {
  /** The tx nLockTime (unix seconds). */
  locktime: number;
  /** The covenant inputs, in tx order. */
  covenantSpends: CovenantSpend[];
  /** The explicit outputs (token outputs carry base-unit amounts). */
  outputs: Output[];
  /** The state written to the state output, when the action rewrites it. */
  nextState?: SubscriptionState | oracle.OracleState;
  /** The settlement, when the action settles. */
  settlement?: Settlement;
  /** The escrow after the action (token subs). */
  escrow?: bigint;
  /** The new settlement anchor written by a settling action (token pull/withdraw/reactivate). */
  lastPeriodTime?: number;
}

/**
 * Plan the token `pull`: settle every elapsed period, pay the supportee
 * `m·amount − fee` and the service `m·fee`, and write the promoted state + the
 * remaining escrow back to the covenant.
 *
 * Output layout (contract `pull`, fixed indices): 0 supportee, 1 service,
 * 2 state, 3 funds.
 */
export function planPull(view: CovenantView, now: number): ActionPlan {
  const { state, stateUtxo, escrowUtxo, stateCategory } = view;
  const escrow = escrowUtxo.token!.amount;
  const settlement = settle(state, escrow - SEED, now);
  if (settlement.m <= 0n) {
    throw new Error(`pull: subscription ${stateCategory} is not due at ${now}`);
  }
  const nextState = withSettlement(state, settlement);
  const fundsCategory = displayFunds(state);
  const lock = hexToBin(covenantLock(stateCategory));
  return {
    locktime: now,
    covenantSpends: [
      { utxo: stateUtxo, name: 'pull' },
      { utxo: escrowUtxo, name: 'pull' },
    ],
    outputs: [
      tokenOut(p2pkhLock(state.supporteePkh), COVENANT_SATS, fundsCategory, settlement.paid),
      tokenOut(p2pkhLock(state.servicePkh), COVENANT_SATS, fundsCategory, settlement.fee),
      stateOut(lock, stateCategory, nextState, COVENANT_SATS),
      tokenOut(lock, COVENANT_SATS, fundsCategory, escrow - settlement.gross),
    ],
    nextState,
    settlement,
    escrow: escrow - settlement.gross,
    lastPeriodTime: nextState.lastPeriodTime,
  };
}

/**
 * Plan the token `withdraw` (supporter only): settle, then reclaim the unearned
 * remainder. Same-category strays (caller inputs) are folded into the payout.
 *
 * Output layout (contract `withdraw`, fixed indices; `gross = 0` shifts later
 * outputs down): [0 supportee, 1 service] if gross > 0, state, funds(retained),
 * supporter payout.
 */
export function planWithdraw(
  view: CovenantView,
  now: number,
  strays: readonly SpendInput[] = [],
): ActionPlan {
  const { state, stateUtxo, escrowUtxo, stateCategory } = view;
  const escrow = escrowUtxo.token!.amount;
  const settlement = settle(state, escrow - SEED, now);
  const straysAmount = sumTokens(strays);
  const retained = settlement.owedPreSettle - settlement.gross + SEED;
  const payout = escrow - settlement.gross - retained + straysAmount;
  if (payout < 0n) {
    throw new Error(`withdraw: escrow ${escrow} is below the reserved amount for ${stateCategory}`);
  }
  const nextState = withSettlement(state, settlement);
  const fundsCategory = displayFunds(state);
  const lock = hexToBin(covenantLock(stateCategory));
  const outputs: Output[] = [];
  if (settlement.gross > 0n) {
    outputs.push(tokenOut(p2pkhLock(state.supporteePkh), COVENANT_SATS, fundsCategory, settlement.paid));
    outputs.push(tokenOut(p2pkhLock(state.servicePkh), COVENANT_SATS, fundsCategory, settlement.fee));
  }
  outputs.push(stateOut(lock, stateCategory, nextState, COVENANT_SATS));
  outputs.push(tokenOut(lock, COVENANT_SATS, fundsCategory, retained));
  outputs.push(tokenOut(p2pkhLock(state.supporterPkh), COVENANT_SATS, fundsCategory, payout));
  return {
    locktime: now,
    covenantSpends: [
      { utxo: stateUtxo, name: 'withdraw' },
      { utxo: escrowUtxo, name: 'withdraw' },
    ],
    outputs,
    nextState,
    settlement,
    escrow: retained,
    lastPeriodTime: nextState.lastPeriodTime,
  };
}

/**
 * Plan the token `reactivate` (supporter only, only while paused): waive the
 * arrears, pay the supportee the spendable escrow (+ the prepaid period in mode
 * A) minus the fee, and promote the terms. The fresh funding arrives as token
 * inputs the caller supplies; the covenant derives `newFunds` from them.
 */
export function planReactivate(
  view: CovenantView,
  now: number,
  fundingInputs: readonly SpendInput[],
): ActionPlan {
  const { state, stateUtxo, escrowUtxo, stateCategory } = view;
  const escrow = escrowUtxo.token!.amount;

  const n = BigInt(Math.floor((now - state.lastPeriodTime) / state.period));
  // Paused ⟺ escrow < payable (the contract's own gate).
  if (escrow >= state.amount * n) {
    throw new Error(`reactivate: rejected while funded for ${stateCategory}`);
  }
  const spendable = escrow - SEED;
  const m = spendable / state.amount;
  const fee = m * perPeriodFee(state.amount) + (state.mode === 1 ? 0n : perPeriodFee(state.amountNext));
  const supporteeAmount = spendable + (state.mode === 1 ? 0n : state.amountNext) - fee;

  const newFunds = sumTokens(fundingInputs);
  if (newFunds < state.amountNext) {
    throw new Error(
      `reactivate: at least one fresh period (${state.amountNext} units) must be funded for ${stateCategory}`,
    );
  }
  const nextState: SubscriptionState = {
    ...state,
    amount: state.amountNext,
    period: state.periodNext,
    lastPeriodTime: state.lastPeriodTime + Number(n) * state.period,
  };
  const contractBalance = SEED + (state.mode === 1 ? newFunds : newFunds - state.amountNext);

  const fundsCategory = displayFunds(state);
  const lock = hexToBin(covenantLock(stateCategory));
  const outputs: Output[] = [];
  if (supporteeAmount > 0n) {
    outputs.push(tokenOut(p2pkhLock(state.supporteePkh), COVENANT_SATS, fundsCategory, supporteeAmount));
  }
  if (fee > 0n) {
    outputs.push(tokenOut(p2pkhLock(state.servicePkh), COVENANT_SATS, fundsCategory, fee));
  }
  outputs.push(stateOut(lock, stateCategory, nextState, COVENANT_SATS));
  outputs.push(tokenOut(lock, COVENANT_SATS, fundsCategory, contractBalance));
  return {
    locktime: now,
    covenantSpends: [
      { utxo: stateUtxo, name: 'reactivate' },
      { utxo: escrowUtxo, name: 'reactivate' },
    ],
    outputs,
    nextState,
    escrow: contractBalance,
    lastPeriodTime: nextState.lastPeriodTime,
  };
}

/**
 * Plan the permissionless token `fund` (top-up): no settle, the state NFT is
 * carried through unchanged, the escrow grows by the caller's token inputs.
 */
export function planFund(view: CovenantView, now: number, fundingInputs: readonly SpendInput[]): ActionPlan {
  const { state, stateUtxo, escrowUtxo, stateCategory } = view;
  const escrow = escrowUtxo.token!.amount;
  const total = escrow + sumTokens(fundingInputs);
  const fundsCategory = displayFunds(state);
  const lock = hexToBin(covenantLock(stateCategory));
  return {
    locktime: now,
    covenantSpends: [
      { utxo: stateUtxo, name: 'fund' },
      { utxo: escrowUtxo, name: 'fund' },
    ],
    outputs: [
      stateOut(lock, stateCategory, state, COVENANT_SATS),
      tokenOut(lock, COVENANT_SATS, fundsCategory, total),
    ],
    nextState: state,
    escrow: total,
    lastPeriodTime: state.lastPeriodTime,
  };
}

/**
 * Plan the token `modify` (mutual consent): rewrite `amountNext`/`periodNext`,
 * carry the escrow through. No settle — the clock is untouched.
 *
 * Output layout (contract `modify`): 0 state, 1 funds (totalIn).
 */
export function planModify(
  view: CovenantView,
  now: number,
  terms: { amountNext: bigint; periodNext: number },
): ActionPlan {
  requirePositive(terms.amountNext, 'amountNext');
  requirePositive(BigInt(terms.periodNext), 'periodNext');
  const { state, stateUtxo, escrowUtxo, stateCategory } = view;
  const fundsCategory = displayFunds(state);
  const lock = hexToBin(covenantLock(stateCategory));
  const nextState: SubscriptionState = {
    ...state,
    amountNext: terms.amountNext,
    periodNext: terms.periodNext,
  };
  const args = [terms.amountNext, BigInt(terms.periodNext)];
  return {
    locktime: now,
    covenantSpends: [
      { utxo: stateUtxo, name: 'modify', args },
      { utxo: escrowUtxo, name: 'modify', args },
    ],
    outputs: [
      stateOut(lock, stateCategory, nextState, COVENANT_SATS),
      tokenOut(lock, COVENANT_SATS, fundsCategory, escrowUtxo.token!.amount),
    ],
    nextState,
  };
}

/**
 * Plan the token `migrate` (mutual consent): settle-then-swap the unearned
 * remainder into a new funds category. Both parties present.
 *
 * Output layout (contract `migrate`): [0 supportee, 1 service] if gross > 0,
 * state, funds(new escrow), supporter(old remainder).
 */
export function planMigrate(
  view: CovenantView,
  now: number,
  terms: { newFundsCategory: string; newAmount: bigint; newAmountNext: bigint },
  newAssetInputs: readonly SpendInput[],
): ActionPlan {
  requirePositive(terms.newAmount, 'newAmount');
  requirePositive(terms.newAmountNext, 'newAmountNext');
  if (!/^[0-9a-f]{64}$/i.test(terms.newFundsCategory)) {
    throw new Error('newFundsCategory must be a 32-byte category hex');
  }
  const newFundsCategory = terms.newFundsCategory.toLowerCase();
  const { state, stateUtxo, escrowUtxo, stateCategory } = view;
  const escrow = escrowUtxo.token!.amount;
  const settlement = settle(state, escrow - SEED, now);

  const newEscrow = sumCategory(newAssetInputs, newFundsCategory);
  if (newEscrow <= 0n) {
    throw new Error('migrate: at least one new-asset funding input is required');
  }
  const carryOver = terms.newAmount * (settlement.n - settlement.m + BigInt(state.mode));
  if (newEscrow < carryOver + SEED) {
    throw new Error(`migrate: new escrow ${newEscrow} is below the reserved amount ${carryOver + SEED}`);
  }

  const nextState: SubscriptionState = {
    ...state,
    amount: terms.newAmount,
    amountNext: terms.newAmountNext,
    fundsCategory: hexToBin(toInternalCategory(newFundsCategory)),
  };
  const fundsCategory = displayFunds(state);
  const lock = hexToBin(covenantLock(stateCategory));
  const args = [hexToBin(toInternalCategory(newFundsCategory)), terms.newAmount, terms.newAmountNext];
  const outputs: Output[] = [];
  if (settlement.gross > 0n) {
    outputs.push(tokenOut(p2pkhLock(state.supporteePkh), COVENANT_SATS, fundsCategory, settlement.paid));
    outputs.push(tokenOut(p2pkhLock(state.servicePkh), COVENANT_SATS, fundsCategory, settlement.fee));
  }
  outputs.push(stateOut(lock, stateCategory, nextState, COVENANT_SATS));
  outputs.push(tokenOut(lock, COVENANT_SATS, newFundsCategory, newEscrow));
  const oldRemainder = escrow - settlement.gross;
  if (oldRemainder > 0n) {
    outputs.push(tokenOut(p2pkhLock(state.supporterPkh), COVENANT_SATS, fundsCategory, oldRemainder));
  }
  return {
    locktime: now,
    covenantSpends: [
      { utxo: stateUtxo, name: 'migrate', args },
      { utxo: escrowUtxo, name: 'migrate', args },
    ],
    outputs,
    nextState,
    settlement,
  };
}

/**
 * Plan the boundary-gated token `cancel`: settle at the boundary, pay the
 * supportee `m·amount − fee` + service `m·fee`, then the state (zeroed) + the
 * remaining escrow to the supporter. The covenant burns the NFT on cancel.
 *
 * Output layout (contract `cancel`): [0 supportee, 1 service] if gross > 0,
 * 2 state(0 units), 3 funds(supporter).
 */
export function planCancel(view: CovenantView, now: number): ActionPlan {
  const { state, stateUtxo, escrowUtxo, stateCategory } = view;
  const escrow = escrowUtxo.token!.amount;
  const settlement = settle(state, escrow - SEED, now);
  const remaining = escrow - settlement.gross;
  const fundsCategory = displayFunds(state);
  const lock = hexToBin(covenantLock(stateCategory));
  const outputs: Output[] = [];
  if (settlement.gross > 0n) {
    outputs.push(tokenOut(p2pkhLock(state.supporteePkh), COVENANT_SATS, fundsCategory, settlement.paid));
    outputs.push(tokenOut(p2pkhLock(state.servicePkh), COVENANT_SATS, fundsCategory, settlement.fee));
  }
  outputs.push(tokenOut(lock, COVENANT_SATS, fundsCategory, 0n));
  outputs.push(tokenOut(p2pkhLock(state.supporterPkh), COVENANT_SATS, fundsCategory, remaining));
  return {
    locktime: now,
    covenantSpends: [
      { utxo: stateUtxo, name: 'cancel' },
      { utxo: escrowUtxo, name: 'cancel' },
    ],
    outputs,
    settlement,
    escrow: 0n,
  };
}

/**
 * Plan the token `setPkh` (role-key rotation): rewrite one party pkh, carry the
 * escrow through. No settle — the clock is untouched.
 *
 * Output layout (contract `setPkh`): 0 state, 1 funds(escrow).
 */
export function planSetPkh(
  view: CovenantView,
  now: number,
  change: { role: 'supporter' | 'supportee' | 'service'; newPkh: string },
): ActionPlan {
  if (!/^[0-9a-f]{40}$/i.test(change.newPkh)) {
    throw new Error('setPkh: newPkh must be a 20-byte pkh hex');
  }
  const { state, stateUtxo, escrowUtxo, stateCategory } = view;
  const newPkh = hexToBin(change.newPkh);
  const nextState: SubscriptionState =
    change.role === 'supporter'
      ? { ...state, supporterPkh: newPkh }
      : change.role === 'supportee'
        ? { ...state, supporteePkh: newPkh }
        : { ...state, servicePkh: newPkh };
  const fundsCategory = displayFunds(state);
  const lock = hexToBin(covenantLock(stateCategory));
  const args = [newPkh];
  return {
    locktime: now,
    covenantSpends: [
      { utxo: stateUtxo, name: 'setPkh', args },
      { utxo: escrowUtxo, name: 'setPkh', args },
    ],
    outputs: [
      stateOut(lock, stateCategory, nextState, COVENANT_SATS),
      tokenOut(lock, COVENANT_SATS, fundsCategory, escrowUtxo.token!.amount),
    ],
    nextState,
  };
}

// ---------------------------------------------------------------------------
// Oracle-path plans (single UTXO, oracle-priced)
// ---------------------------------------------------------------------------

/** Plan the oracle `modify` (mutual consent): rewrite `amountNext`/`periodNext`. */
export function planOracleModify(
  view: OracleCovenantView,
  now: number,
  terms: { amountNext: bigint; periodNext: number },
): ActionPlan {
  requirePositive(terms.amountNext, 'amountNext');
  requirePositive(BigInt(terms.periodNext), 'periodNext');
  const { state, stateUtxo, stateCategory } = view;
  const nextState: oracle.OracleState = {
    ...state,
    amountNext: terms.amountNext,
    periodNext: terms.periodNext,
  };
  const args = [terms.amountNext, BigInt(terms.periodNext)];
  return {
    locktime: now,
    covenantSpends: [{ utxo: stateUtxo, name: 'modify', args }],
    outputs: [oracleStateOut(stateCategory, nextState, stateUtxo.satoshis)],
    nextState,
  };
}

/**
 * Plan the oracle `withdraw`: settle at the verified `price`, pay the supportee +
 * service when gross > 0, keep `(owedPreSettle − gross) + DUST` and pay the
 * supporter the rest.
 *
 * @param oracleArgs the unlock arguments the covenant verifies (`sig, message, pubkey`).
 */
export function planOracleWithdraw(
  view: OracleCovenantView,
  now: number,
  price: bigint,
  oracleArgs: unknown[],
): ActionPlan & { payout: bigint; retained: bigint } {
  const stateUtxo = view.stateUtxo;
  const settlement = oracle.settleOracle(view.state, stateUtxo.satoshis - oracle.DUST, now, price);
  const nextState: oracle.OracleState = {
    ...oracle.promoted(view.state),
    lastPeriodTime: settlement.newLastPeriodTime,
    lastRate: settlement.newLastRate,
  };
  const retained = settlement.owedPreSettle - settlement.gross + oracle.DUST;
  const payout = stateUtxo.satoshis - settlement.gross - retained;
  if (payout < 0n) {
    throw new Error(`oracle withdraw: balance ${stateUtxo.satoshis} is below the reserved amount for ${view.stateCategory}`);
  }
  const outputs: Output[] = [];
  if (settlement.gross > 0n) {
    outputs.push({ to: p2pkhLock(view.state.supporteePkh), amount: settlement.paid });
    outputs.push({ to: p2pkhLock(view.state.servicePkh), amount: settlement.fee });
  }
  outputs.push(oracleStateOut(view.stateCategory, nextState, retained));
  outputs.push({ to: p2pkhLock(view.state.supporterPkh), amount: payout });
  return {
    locktime: now,
    covenantSpends: [{ utxo: stateUtxo, name: 'withdraw', args: oracleArgs }],
    outputs,
    nextState,
    settlement: settlement as unknown as Settlement,
    payout,
    retained,
  };
}

/**
 * Plan the oracle `reactivate` (supporter only, only while paused): waive the
 * arrears, pay the supportee, promote the terms, and grow the covenant balance by
 * the caller's fresh funding. The funding is carried by the caller's inputs; the
 * covenant reads `newFunds` from its state output value − the prior balance.
 */
export function planOracleReactivate(
  view: OracleCovenantView,
  now: number,
  price: bigint,
  oracleArgs: unknown[],
  fundingInputs: readonly SpendInput[],
): ActionPlan & { supporteeAmount: bigint; fee: bigint; newFunds: bigint } {
  const state = view.state;
  const stateUtxo = view.stateUtxo;
  const stateCategory = view.stateCategory;
  const balance = stateUtxo.satoshis;
  const gppOld = oracle.grossPerPeriod(state.amount, price);
  const gppNew = oracle.grossPerPeriod(state.amountNext, price);
  const n = BigInt(Math.floor((now - state.lastPeriodTime) / state.period));
  // Paused ⟺ balance < payable (the contract's own gate).
  if (balance >= gppOld * n) {
    throw new Error(`oracle reactivate: rejected while funded for ${stateCategory}`);
  }
  const spendable = balance - oracle.DUST;
  const m = spendable / gppOld;
  const fee = m * oracle.perPeriodFee(gppOld) + (state.mode === 1 ? 0n : oracle.perPeriodFee(gppNew));
  const supporteeAmount = spendable + (state.mode === 1 ? 0n : gppNew) - fee;

  const newFunds = fundingInputs.reduce((sum, i) => sum + i.satoshis, 0n);
  if (newFunds < gppNew) {
    throw new Error(
      `oracle reactivate: at least one fresh period (${gppNew} sats) must be funded for ${stateCategory}`,
    );
  }
  const nextState: oracle.OracleState = {
    ...state,
    amount: state.amountNext,
    period: state.periodNext,
    lastPeriodTime: state.lastPeriodTime + Number(n) * state.period,
    lastRate: Number(price),
  };
  const contractBalance =
    state.mode === 1 ? balance + newFunds : balance + newFunds - gppNew;

  const outputs: Output[] = [];
  if (supporteeAmount > 0n) outputs.push({ to: p2pkhLock(state.supporteePkh), amount: supporteeAmount });
  if (fee > 0n) outputs.push({ to: p2pkhLock(state.servicePkh), amount: fee });
  outputs.push(oracleStateOut(stateCategory, nextState, contractBalance));
  return {
    locktime: now,
    covenantSpends: [{ utxo: stateUtxo, name: 'reactivate', args: oracleArgs }],
    outputs,
    nextState,
    supporteeAmount,
    fee,
    newFunds,
  };
}

/**
 * Plan the oracle `migrate` (oracle-key swap): settle at `price` and write
 * `oraclePkHash = hash160(newOraclePubkey)`.
 *
 * `service` mode prices at the stored `lastRate` and needs no message (the
 * contract skips `verifyOracle`), so `oracleArgs` are typed dummies the ABI
 * encoder needs but never reads (datasig 64 B, message 16 B, pubkey 33 B).
 */
export function planOracleMigrate(
  view: OracleCovenantView,
  now: number,
  options: {
    newOraclePubkey: string;
    newOraclePkHash: string;
    price: bigint;
    refreshRate: boolean;
    oracleArgs: unknown[];
  },
): ActionPlan & { newOraclePkHash: string } {
  const { state, stateUtxo, stateCategory } = view;
  const balance = stateUtxo.satoshis;
  const settlement = oracle.settleOracle(state, balance - oracle.DUST, now, options.price);
  const nextState: oracle.OracleState = {
    ...state,
    lastPeriodTime: settlement.newLastPeriodTime,
    oraclePkHash: hexToBin(options.newOraclePkHash),
    lastRate: options.refreshRate ? Number(options.price) : state.lastRate,
  };
  const outputs: Output[] = [];
  if (settlement.gross > 0n) {
    outputs.push({ to: p2pkhLock(state.supporteePkh), amount: settlement.paid });
    outputs.push({ to: p2pkhLock(state.servicePkh), amount: settlement.fee });
  }
  outputs.push(oracleStateOut(stateCategory, nextState, balance - settlement.gross));
  return {
    locktime: now,
    covenantSpends: [
      {
        utxo: stateUtxo,
        name: 'migrate',
        args: [hexToBin(options.newOraclePkHash), ...options.oracleArgs],
      },
    ],
    outputs,
    nextState,
    settlement: settlement as unknown as Settlement,
    newOraclePkHash: options.newOraclePkHash,
  };
}

// ---------------------------------------------------------------------------
// Assembling the unsigned transaction
// ---------------------------------------------------------------------------

export interface BuildActionOptions {
  /** The plan from one of the `plan*` functions. */
  plan: ActionPlan;
  /** The state category (display order) — selects the covenant assembly. */
  stateCategory: string;
  /** `token` (default) or `oracle` — selects the contract artifact. */
  asset?: 'token' | 'oracle';
  /** The provider (data comes from the caller; the TVM-free path never reads it). */
  provider: NetworkProvider;
  /** The caller's inputs, in tx order (presence, funding, strays). */
  inputs?: readonly SpendInput[];
  /**
   * The change input: it pays the fee and receives the BCH change. Defaults to
   * the first caller input (the common app case: the signer pays).
   */
  change?: SpendInput;
  /** Fee rate in sat/byte (defaults to `FEE_RATE`). */
  feeRate?: number;
}

/**
 * Assemble the final unsigned transaction for a plan.
 *
 * The change/fee input is added **last**, and the change output is decided by
 * `addBchChangeOutputIfNeeded({ to, feeRate })` — the one-step change/dust rule
 * the txserver has always used (design.md add-app-side-tx § Fee). Token outputs
 * never absorb change, so there is no token-change step.
 *
 * **Identical output by construction.** The tx is a pure function of the plan +
 * the caller's inputs + the change input + the fee rate; the app and the server
 * pass the same values, so they get the same bytes (parity test).
 */
export function buildAction(options: BuildActionOptions): UnsignedActionTx {
  const asset = options.asset ?? 'token';
  const contract = new Contract(
    asset === 'oracle' ? oracleArtifact : artifact,
    [hexToBin(toInternalCategory(options.stateCategory))],
    { provider: options.provider, contractType: 'p2sh32' },
  );
  const unlock = contract.unlock as unknown as Record<string, (...args: unknown[]) => Unlocker>;

  const tx = new TransactionBuilder({ provider: options.provider }).setLocktime(options.plan.locktime);
  for (const spend of options.plan.covenantSpends) {
    tx.addInput(toSpendable(spend.utxo), unlock[spend.name]!(...(spend.args ?? [])));
  }
  tx.addOutputs(options.plan.outputs);

  const signableInputs: SignableInput[] = [];
  const caller = options.inputs ?? [];
  for (const input of caller) {
    const index = tx.inputs.length;
    tx.addInput(toSpendable(input), presenceUnlocker(input.lockingBytecode));
    signableInputs.push({
      index,
      lockingBytecode: input.lockingBytecode.toLowerCase(),
      satoshis: input.satoshis.toString(),
      address: p2pkhAddress(input.lockingBytecode),
      ...(input.token === undefined
        ? {}
        : { token: { category: input.token.category, amount: input.token.amount.toString() } }),
    });
  }
  const change = options.change ?? caller[caller.length - 1];
  if (change === undefined) {
    throw new Error('buildAction: a change input is required');
  }
  // The change input must be a signed input. If it is already among the caller
  // inputs (the common case — the fee payer is a wallet/server UTXO), it was
  // added and made signable in the loop above; do not add it twice. Otherwise add
  // it here and make it signable too.
  const changeAlreadyInput = caller.some((i) => i.txid === change.txid && i.vout === change.vout);
  if (!changeAlreadyInput) {
    const index = tx.inputs.length;
    tx.addInput(toSpendable(change), presenceUnlocker(change.lockingBytecode));
    signableInputs.push({
      index,
      lockingBytecode: change.lockingBytecode.toLowerCase(),
      satoshis: change.satoshis.toString(),
      address: p2pkhAddress(change.lockingBytecode),
      ...(change.token === undefined
        ? {}
        : { token: { category: change.token.category, amount: change.token.amount.toString() } }),
    });
  }
  tx.addBchChangeOutputIfNeeded({
    to: hexToBin(change.lockingBytecode),
    feeRate: options.feeRate ?? FEE_RATE,
  });

  const unsignedHex = tx.build();
  const totalIn = sumSats(tx.inputs);
  const totalOut = tx.outputs.reduce((sum, o) => sum + o.amount, 0n);
  return {
    unsignedHex,
    txid: txidOf(unsignedHex),
    signableInputs,
    sourceOutputs: sourceOutputsOf(tx.inputs),
    fee: totalIn - totalOut,
  };
}

/** The txid of a raw transaction hex (double-sha256, reversed). */
export function txidOf(hex: string): string {
  const bytes = hexToBin(hex);
  const digest = sha256.hash(sha256.hash(bytes));
  return Buffer.from(Uint8Array.from([...digest].reverse())).toString('hex');
}

/** Map a covenant UTXO to the shape `TransactionBuilder.addInput` accepts. */
function toSpendable(utxo: UtxoLike): never {
  return {
    txid: utxo.txid,
    vout: utxo.vout,
    satoshis: utxo.satoshis,
    lockingBytecode: utxo.lockingBytecode ?? '',
    ...(utxo.token === undefined ? {} : { token: utxo.token }),
  } as never;
}

/** A correctly-sized unsigned P2PKH placeholder (the signer replaces it). */
export function presenceUnlocker(lockingBytecode: string): Unlocker {
  return {
    generateUnlockingBytecode: () => new Uint8Array(P2PKH_UNLOCK_SIZE),
    placeholder: true,
    lockingBytecode: lockingBytecode.toLowerCase(),
  } as unknown as Unlocker;
}

/** The positional source outputs for a builder's inputs (one per input, in tx order). */
export function sourceOutputsOf(
  inputs: readonly { txid: string; vout: number; satoshis: bigint; token?: { category: string; amount: bigint; nft?: { capability: 'none' | 'mutable' | 'minting'; commitment: string } } }[],
): SourceOutput[] {
  return inputs.map((input) => ({
    outpointTransactionHash: input.txid,
    outpointIndex: input.vout,
    unlockingBytecode: '',
    valueSatoshis: input.satoshis.toString(),
    ...(input.token === undefined
      ? {}
      : {
          token: {
            category: input.token.category,
            amount: input.token.amount.toString(),
            ...(input.token.nft === undefined ? {} : { nft: input.token.nft }),
          },
        }),
  }));
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

/** The funds category (display order) of a token covenant. */
export function displayFunds(state: SubscriptionState): string {
  return reverseCategory(binToHex(state.fundsCategory));
}

/** The next state after a settlement (always-replace: promoted terms + new anchor). */
export function withSettlement(state: SubscriptionState, settlement: Settlement): SubscriptionState {
  return {
    ...state,
    amount: settlement.newAmount,
    period: settlement.newPeriod,
    lastPeriodTime: settlement.newLastPeriodTime,
  };
}

function tokenOut(to: Uint8Array, amount: bigint, category: string, tokenAmount: bigint): Output {
  return { to, amount, token: { category, amount: tokenAmount } };
}

function stateOut(
  to: Uint8Array,
  stateCategory: string,
  state: SubscriptionState,
  amount: bigint,
): Output {
  return {
    to,
    amount,
    token: {
      category: stateCategory,
      amount: 0n,
      nft: { capability: 'mutable', commitment: binToHex(encodeCommitment(state)) },
    },
  };
}

function oracleStateOut(
  stateCategory: string,
  state: oracle.OracleState,
  amount: bigint,
): Output {
  return {
    to: hexToBin(oracleCovenantLock(stateCategory)),
    amount,
    token: {
      category: stateCategory,
      amount: 0n,
      nft: { capability: 'mutable', commitment: binToHex(oracle.encodeCommitment(state)) },
    },
  };
}

function sumSats(inputs: readonly { satoshis: bigint }[]): bigint {
  return inputs.reduce((sum, i) => sum + i.satoshis, 0n);
}

function sumTokens(inputs: readonly SpendInput[]): bigint {
  return inputs.reduce((sum, i) => sum + (i.token?.amount ?? 0n), 0n);
}

function sumCategory(inputs: readonly SpendInput[], category: string): bigint {
  const wanted = category.toLowerCase();
  return inputs
    .filter((i) => i.token !== undefined && i.token.category.toLowerCase() === wanted)
    .reduce((sum, i) => sum + (i.token?.amount ?? 0n), 0n);
}

function requirePositive(value: bigint, field: string): void {
  if (value <= 0n) throw new Error(`${field} must be positive`);
}

/** The P2PKH cashaddr of a locking bytecode (mainnet prefix; decode is prefix-agnostic). */
export function p2pkhAddress(lockingBytecode: string): string {
  const bytes = hexToBin(lockingBytecode);
  if (bytes.length !== 25 || bytes[0] !== 0x76 || bytes[23] !== 0x88 || bytes[24] !== 0xac) {
    throw new Error('p2pkhAddress: not a P2PKH locking bytecode');
  }
  const encoded = encodeCashAddress({
    prefix: CashAddressNetworkPrefix.mainnet,
    type: CashAddressType.p2pkh,
    payload: bytes.slice(3, 23),
  });
  return typeof encoded === 'string' ? encoded : (encoded as { address: string }).address;
}

