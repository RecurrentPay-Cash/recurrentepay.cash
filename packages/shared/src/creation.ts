/**
 * Subscription creation builder (task 7.6).
 *
 * Creation is **not a covenant spend** — the covenant has no `create()` function.
 * The covenant address is derived from a fresh token category, so the builder
 * uses the canonical **two-transaction flow**:
 *
 *   Carrier `P` — a transaction whose **output 0** is a plain BCH carrier
 *   (dust). `P.txid` becomes `stateCategory` (CashTokens: the category of a
 *   genesis token is the outpoint transaction hash of the input spending
 *   output `0` of its parent).
 *
 *   Creation `C` — spends `(P, 0)` and mints the subscription:
 *     - one `mutable` state NFT of `stateCategory` (commitment = initial state),
 *     - the escrow (`fundsCategory`, at least `amount + SEED`),
 *     both locked to the covenant, **co-created** (same txid).
 *
 * The builder returns **unsigned** transactions plus the source outputs the
 * wallet needs (WizardConnect signs P2PKH inputs). The caller signs `P`, derives
 * `stateCategory` from the signed bytes, builds `C`, signs it, and broadcasts
 * `P` then `C`.
 *
 * Token subscriptions only for now; oracle creation additionally needs the first
 * signed oracle message / `lastRate` (tracked in `tasks.md` 7.6).
 */
import {
  CashAddressNetworkPrefix,
  CashAddressType,
  binToHex,
  decodeTransaction,
  encodeCashAddress,
  hashTransactionUiOrder,
  hexToBin,
  type Input,
  type Output,
} from "@bitauth/libauth";
import artifact from "contracts/artifacts/token-subscription.artifact.js";
import { encodeCommitment, SEED, type Mode, type SubscriptionState } from "./commitment.js";
import { covenantLockingBytecode, reverseCategory } from "./escrow.js";

/** Satoshis parked on each covenant UTXO (token dust limit is 1000). */
export const COVENANT_SATS = 1000n;
/** Assumed P2PKH unlocking-script size for fee estimation (DER sig + pubkey). */
const P2PKH_UNLOCK_SIZE = 107;

/** A wallet UTXO the builder can spend. Categories are in **display** (UI) order. */
export interface CreationUtxo {
  txid: string;
  vout: number;
  satoshis: bigint;
  lockingBytecode: string;
  token?: {
    category: string;
    amount: bigint;
    nft?: { capability: "none" | "mutable" | "minting"; commitment: string };
  };
}

/** A source output in the shape WizardConnect's `signTransaction` expects. */
export interface CreationSourceOutput {
  outpointTransactionHash: Uint8Array;
  outpointIndex: number;
  unlockingBytecode: Uint8Array;
  valueSatoshis: bigint;
  lockingBytecode: Uint8Array;
  token?: {
    category: Uint8Array;
    amount: bigint;
    nft?: { capability: "none" | "mutable" | "minting"; commitment: Uint8Array };
  };
}

/** An unsigned transaction plus the source outputs for its inputs. */
export interface UnsignedCreationTx {
  transaction: {
    version: number;
    locktime: number;
    inputs: Input[];
    outputs: Output[];
  };
  sourceOutputs: CreationSourceOutput[];
}

export interface BuildCarrierOptions {
  /** The supporter's BCH UTXOs (P2PKH) used to fund the carrier + fee. */
  inputs: CreationUtxo[];
  /** The carrier output is paid to this locking bytecode (supporter P2PKH). */
  carrierLockingBytecode: string;
  /** Change goes back to this locking bytecode (supporter P2PKH). */
  changeLockingBytecode: string;
  /** The carrier output value (dust). Defaults to `COVENANT_SATS`. */
  carrierSatoshis?: bigint;
  /** Fee rate in sats/byte (default 1). */
  feeRate?: number;
}

/** Build the unsigned carrier `P` (output 0 = the genesis carrier). */
export function buildCarrier(options: BuildCarrierOptions): UnsignedCreationTx {
  const carrierSats = options.carrierSatoshis ?? COVENANT_SATS;
  const feeRate = options.feeRate ?? 1;
  const totalIn = sumSats(options.inputs);
  const fee = estimateFee(options.inputs.length, 2, feeRate);
  const change = totalIn - carrierSats - fee;
  if (change < 0n) {
    throw new Error("carrier: inputs do not cover the carrier output + fee");
  }
  const outputs: Output[] = [
    {
      valueSatoshis: carrierSats,
      lockingBytecode: hexToBin(options.carrierLockingBytecode),
    },
  ];
  if (change > 0n) {
    outputs.push({
      valueSatoshis: change,
      lockingBytecode: hexToBin(options.changeLockingBytecode),
    });
  }
  return {
    transaction: {
      version: 2,
      locktime: 0,
      inputs: options.inputs.map(toInput),
      outputs,
    },
    sourceOutputs: options.inputs.map(toSourceOutput),
  };
}

/** The `stateCategory` of a **signed** carrier transaction (display order). */
export function stateCategoryFromCarrier(signedCarrierHex: string): string {
  const decoded = decodeTransaction(hexToBin(signedCarrierHex));
  if (typeof decoded === "string") {
    throw new Error(`carrier: cannot decode signed transaction: ${decoded}`);
  }
  return binToHex(hashTransactionUiOrder(hexToBin(signedCarrierHex)));
}

export interface CreationTerms {
  supporterPkh: string;
  supporteePkh: string;
  servicePkh: string;
  /** Amount in the sub's asset base units (token base units for a token sub). */
  amount: bigint;
  /** Period in seconds. */
  period: number;
  mode: Mode;
  /** The asset (funds) category, display order. */
  fundsCategory: string;
  /** Creation time in unix seconds — anchors `lastPeriodTime`. */
  now: number;
}

export interface BuildCreationOptions {
  terms: CreationTerms;
  /** The signed carrier's txid (display order) — becomes `stateCategory`. */
  stateCategory: string;
  /** The carrier output spent as input 0: value + locking bytecode. */
  carrier: { txid: string; vout: 0; satoshis: bigint; lockingBytecode: string };
  /** Funds-category UTXOs covering at least `amount + SEED`. */
  fundsInputs: CreationUtxo[];
  /** Extra BCH UTXOs to cover covenant sats + fee (optional). */
  feeInputs?: CreationUtxo[];
  /** Change destination (supporter P2PKH). */
  changeLockingBytecode: string;
  /** The network prefix for the derived covenant address. */
  network?: "bitcoincash" | "bchtest" | "bchreg";
  /** Escrow amount; defaults to `amount + SEED` (one period + seed). */
  escrowAmount?: bigint;
  /** Satoshis parked on each covenant output (default 1000). */
  covenantSats?: bigint;
  /** Fee rate in sats/byte (default 1). */
  feeRate?: number;
}

export interface BuiltCreation extends UnsignedCreationTx {
  stateCategory: string;
  /** The asset (funds) category, display order. */
  fundsCategory: string;
  covenantLockingBytecode: string;
  covenantAddress: string;
  commitment: Uint8Array;
  state: SubscriptionState;
  escrowAmount: bigint;
}

/** Build the unsigned creation transaction `C`. */
export function buildCreation(options: BuildCreationOptions): BuiltCreation {
  const { terms, stateCategory } = options;
  const covenantSats = options.covenantSats ?? COVENANT_SATS;
  const feeRate = options.feeRate ?? 1;
  const escrowAmount = options.escrowAmount ?? terms.amount + SEED;

  if (terms.amount <= 0n) throw new Error("creation: amount must be positive");
  if (terms.period <= 0) throw new Error("creation: period must be positive");

  const fundsIn = options.fundsInputs.reduce(
    (total, input) => total + (input.token?.amount ?? 0n),
    0n,
  );
  if (fundsIn < escrowAmount) {
    throw new Error(
      `creation: funds inputs cover ${fundsIn}, need ${escrowAmount} (amount + seed)`,
    );
  }
  const leftover = fundsIn - escrowAmount;
  const fundsInternal = reverseCategory(terms.fundsCategory);
  const stateCategoryInternal = reverseCategory(stateCategory);
  const covenantLock = covenantLockingBytecode(
    stateCategoryInternal,
    artifact.bytecode,
  );
  const state: SubscriptionState = {
    supporterPkh: hexToBin(terms.supporterPkh),
    supporteePkh: hexToBin(terms.supporteePkh),
    servicePkh: hexToBin(terms.servicePkh),
    amount: terms.amount,
    amountNext: terms.amount,
    period: terms.period,
    periodNext: terms.period,
    lastPeriodTime: terms.mode === 0 ? terms.now - terms.period : terms.now,
    mode: terms.mode,
    fundsCategory: hexToBin(fundsInternal),
  };
  const commitment = encodeCommitment(state);

  const inputs = [
    options.carrier,
    ...options.fundsInputs,
    ...(options.feeInputs ?? []),
  ];
  const totalIn = sumSats(inputs);
  const covenantOut = covenantSats * 2n; // state + escrow
  const tokenChangeSats = leftover > 0n ? covenantSats : 0n;
  const outputCount = 2 + (leftover > 0n ? 1 : 0) + 1; // + bch change
  const fee = estimateFee(inputs.length, outputCount, feeRate);
  const change = totalIn - covenantOut - tokenChangeSats - fee;
  if (change < 0n) {
    throw new Error("creation: inputs do not cover the covenant outputs + fee");
  }

  const outputs: Output[] = [
    {
      valueSatoshis: covenantSats,
      lockingBytecode: hexToBin(covenantLock),
      token: {
        category: hexToBin(stateCategory),
        amount: 0n,
        nft: { capability: "mutable", commitment },
      },
    },
    {
      valueSatoshis: covenantSats,
      lockingBytecode: hexToBin(covenantLock),
      token: { category: hexToBin(terms.fundsCategory), amount: escrowAmount },
    },
  ];
  if (leftover > 0n) {
    outputs.push({
      valueSatoshis: covenantSats,
      lockingBytecode: hexToBin(options.changeLockingBytecode),
      token: { category: hexToBin(terms.fundsCategory), amount: leftover },
    });
  }
  if (change > 0n) {
    outputs.push({
      valueSatoshis: change,
      lockingBytecode: hexToBin(options.changeLockingBytecode),
    });
  }

  const built: BuiltCreation = {
    stateCategory,
    fundsCategory: terms.fundsCategory,
    covenantLockingBytecode: covenantLock,
    covenantAddress: p2sh32Address(covenantLock, options.network ?? "bitcoincash"),
    commitment,
    state,
    escrowAmount,
    transaction: {
      version: 2,
      locktime: terms.now,
      inputs: inputs.map(toInput),
      outputs,
    },
    sourceOutputs: inputs.map(toSourceOutput),
  };
  validateCreationInvariants(built);
  return built;
}

/** Assert the builder invariants the txserver's genesis validation enforces. */
export function validateCreationInvariants(built: BuiltCreation): void {
  const stateOutputs = built.transaction.outputs.filter(
    (output) =>
      output.token !== undefined &&
      binToHex(output.token.category) === built.stateCategory,
  );
  if (stateOutputs.length !== 1) {
    throw new Error("creation: expected exactly one output of the state category");
  }
  if (stateOutputs[0]?.token?.nft?.capability !== "mutable") {
    throw new Error("creation: the state NFT must be mutable");
  }
  const minting = built.transaction.outputs.some(
    (output) =>
      output.token?.nft?.capability === "minting" &&
      binToHex(output.token.category) === built.stateCategory,
  );
  if (minting) {
    throw new Error("creation: no minting NFT of the state category is allowed");
  }
  const fundsCategoryDisplay = built.fundsCategory;
  const escrowOutput = built.transaction.outputs.find(
    (output) =>
      output.token !== undefined &&
      binToHex(output.token.category) === fundsCategoryDisplay,
  );
  if (escrowOutput === undefined) {
    throw new Error("creation: escrow output missing");
  }
  if (escrowOutput.token!.amount < built.state.amount + SEED) {
    throw new Error("creation: escrow must be at least amount + seed");
  }
  if (binToHex(escrowOutput.lockingBytecode) !== built.covenantLockingBytecode) {
    throw new Error("creation: escrow must be locked to the covenant script");
  }
  if (binToHex(stateOutputs[0]!.lockingBytecode) !== built.covenantLockingBytecode) {
    throw new Error("creation: state must be locked to the covenant script");
  }
}

/** Build the P2SH32 cashaddr from a covenant locking bytecode (`aa20<32>87`). */
export function p2sh32Address(
  lockingBytecodeHex: string,
  network: "bitcoincash" | "bchtest" | "bchreg" = "bitcoincash",
): string {
  const lock = hexToBin(lockingBytecodeHex);
  if (lock.length !== 35 || lock[0] !== 0xaa || lock[1] !== 0x20 || lock[34] !== 0x87) {
    throw new Error("creation: not a P2SH32 locking bytecode");
  }
  const payload = lock.slice(2, 34);
  const encoded = encodeCashAddress({
    prefix: network as `${CashAddressNetworkPrefix}`,
    type: CashAddressType.p2sh,
    payload,
  });
  if (typeof encoded === "string") return encoded;
  return (encoded as { address: string }).address;
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function toInput(utxo: { txid: string; vout: number }): Input {
  return {
    outpointTransactionHash: hexToBin(utxo.txid),
    outpointIndex: utxo.vout,
    sequenceNumber: 0xffffffff,
    unlockingBytecode: new Uint8Array(),
  };
}

function toSourceOutput(utxo: CreationUtxo): CreationSourceOutput {
  return {
    outpointTransactionHash: hexToBin(utxo.txid),
    outpointIndex: utxo.vout,
    unlockingBytecode: new Uint8Array(),
    valueSatoshis: utxo.satoshis,
    lockingBytecode: hexToBin(utxo.lockingBytecode),
    ...(utxo.token === undefined
      ? {}
      : {
          token: {
            category: hexToBin(utxo.token.category),
            amount: utxo.token.amount,
            ...(utxo.token.nft === undefined
              ? {}
              : {
                  nft: {
                    capability: utxo.token.nft.capability,
                    commitment: hexToBin(utxo.token.nft.commitment),
                  },
                }),
          },
        }),
  };
}

function sumSats(utxos: ReadonlyArray<{ satoshis: bigint }>): bigint {
  return utxos.reduce((total, utxo) => total + utxo.satoshis, 0n);
}

function estimateFee(
  inputCount: number,
  outputCount: number,
  feeRate: number,
): bigint {
  const base = 10 + inputCount * 36 + outputCount * 43;
  const unlocking = inputCount * P2PKH_UNLOCK_SIZE;
  return BigInt(Math.ceil((base + unlocking) * feeRate));
}
