"use client";

/**
 * Subscription creation flow (task 7.6 wiring).
 *
 * Orchestrates the two-transaction creation against the shared builder:
 *
 *   build carrier P → wallet signs + broadcasts P → derive stateCategory →
 *   build creation C (state NFT + co-created escrow) → wallet signs + broadcasts
 *   C → register the sub with the txserver → link the plan (optional).
 *
 * The UTXO source (`GET /wallet/utxos`) and the wallet signer are injected so the
 * flow is unit-testable without a wallet or a server.
 */
import {
  binToHex,
  encodeTransaction,
  hashTransactionUiOrder,
  hexToBin,
} from "@bitauth/libauth";
import {
  buildCarrier,
  buildCreation,
  stateCategoryFromCarrier,
  COVENANT_SATS,
  type CreationUtxo,
} from "shared";
import type { PreparedTransaction, WalletUtxo } from "@/lib/txserver";
import type { DerivedAddress } from "@/components/wallet-provider";
import { walletInputs, selectBchInput, selectTokenInput } from "@/lib/actions";
import { p2pkhLockFromPkh } from "@/lib/wallet/derive";

export interface CreationPlanTerms {
  supporterPkh: string;
  supporteePkh: string;
  servicePkh: string;
  amount: bigint;
  period: number;
  mode: 0 | 1;
  fundsCategory: string;
  planId?: number;
}

export interface CreationFlowDeps {
  walletUtxos: () => Promise<WalletUtxo[]>;
  addresses: DerivedAddress[];
  network: "mainnet" | "testnet" | "regtest";
  /** Sign (and, when asked, broadcast) a transaction. Returns the signed hex. */
  sign: (request: {
    unsignedHex: string;
    sourceOutputs: unknown[];
    inputPaths: Array<[number, "receive", number]>;
    broadcast: boolean;
    userPrompt?: string;
  }) => Promise<string>;
  discover: (body: {
    txid: string;
    stateCategory: string;
    assetType?: "token" | "oracle";
  }) => Promise<unknown>;
  link?: (stateCategory: string, planId: number) => Promise<unknown>;
  now: number;
}

export interface CreationFlowResult {
  stateCategory: string;
  txid: string;
  covenantAddress: string;
}

function networkPrefix(network: CreationFlowDeps["network"]): "bitcoincash" | "bchtest" | "bchreg" {
  if (network === "testnet") return "bchtest";
  if (network === "regtest") return "bchreg";
  return "bitcoincash";
}

function toCreationUtxo(utxo: WalletUtxo): CreationUtxo {
  return {
    txid: utxo.txid,
    vout: utxo.vout,
    satoshis: BigInt(utxo.satoshis),
    lockingBytecode: utxo.lockingBytecode,
    ...(utxo.token === undefined || utxo.token === null
      ? {}
      : {
          token: {
            category: utxo.token.category,
            amount: BigInt(utxo.token.amount),
          },
        }),
  };
}

/**
 * Run the creation flow. Throws a user-readable error when the wallet lacks a
 * required input; the wizard shows it.
 */
export async function createSubscriptionFlow(
  deps: CreationFlowDeps,
  terms: CreationPlanTerms,
): Promise<CreationFlowResult> {
  if (terms.supporterPkh === "") {
    throw new Error("Connect a wallet before creating a subscription.");
  }
  const supporterLock = p2pkhLockFromPkh(terms.supporterPkh);
  const utxos = await deps.walletUtxos();
  const inputs = walletInputs(utxos, deps.addresses);

  const bch = selectBchInput(inputs);
  if (bch === null) {
    throw new Error("Your wallet holds no BCH to build the creation transactions.");
  }

  // 1. Carrier P.
  const carrier = buildCarrier({
    inputs: [toCreationUtxo(bch.utxo)],
    carrierLockingBytecode: supporterLock,
    changeLockingBytecode: supporterLock,
    carrierSatoshis: COVENANT_SATS,
  });
  const signedCarrier = await deps.sign({
    unsignedHex: binToHex(encodeTransaction(carrier.transaction)),
    sourceOutputs: carrier.sourceOutputs,
    inputPaths: [[0, "receive", bch.addressIndex]],
    broadcast: true,
    userPrompt: "Create subscription (1 of 2)",
  });
  const stateCategory = stateCategoryFromCarrier(signedCarrier);
  const carrierSats = carrier.transaction.outputs[0]!.valueSatoshis;

  // 2. Funding inputs for escrow + fee.
  const escrowNeed = terms.amount + 1n; // amount + SEED
  const fundsInput = selectTokenInput(
    inputs,
    terms.fundsCategory,
    escrowNeed,
  );
  if (fundsInput === null) {
    throw new Error(
      `Your wallet holds no ${terms.fundsCategory.slice(0, 8)}… tokens to fund the first period.`,
    );
  }

  // Fee inputs for the creation tx: the carrier's change output (deterministic
  // outpoint `(P, 1)`, address index 0) plus, if present, one other BCH UTXO.
  // Using the carrier change guarantees the covenant dust + fee are covered even
  // when the wallet holds a single BCH UTXO.
  const feeSpecs: Array<{ utxo: CreationUtxo; addressIndex: number }> = [];
  const carrierChange = carrier.transaction.outputs[1];
  if (carrierChange !== undefined && carrierChange.valueSatoshis > 0n) {
    feeSpecs.push({
      utxo: {
        txid: stateCategory,
        vout: 1,
        satoshis: carrierChange.valueSatoshis,
        lockingBytecode: supporterLock,
      },
      addressIndex: 0,
    });
  }
  let extraBchAdded = false;
  for (const pair of inputs) {
    if (extraBchAdded) break;
    if (pair.utxo.token === undefined || pair.utxo.token === null) {
      if (pair.utxo !== bch.utxo) {
        feeSpecs.push({
          utxo: toCreationUtxo(pair.utxo),
          addressIndex: pair.addressIndex,
        });
        extraBchAdded = true;
      }
    }
  }

  const creation = buildCreation({
    terms: {
      supporterPkh: terms.supporterPkh,
      supporteePkh: terms.supporteePkh,
      servicePkh: terms.servicePkh,
      amount: terms.amount,
      period: terms.period,
      mode: terms.mode,
      fundsCategory: terms.fundsCategory,
      now: deps.now,
    },
    stateCategory,
    carrier: {
      txid: stateCategory,
      vout: 0,
      satoshis: carrierSats,
      lockingBytecode: supporterLock,
    },
    fundsInputs: [toCreationUtxo(fundsInput.utxo)],
    feeInputs: feeSpecs.map((spec) => spec.utxo),
    changeLockingBytecode: supporterLock,
    network: networkPrefix(deps.network),
  });

  // 3. Creation C — inputs: carrier, funds input, fee input(s).
  const fullInputPaths: Array<[number, "receive", number]> = [
    [0, "receive", bch.addressIndex],
    [1, "receive", fundsInput.addressIndex],
    ...feeSpecs.map(
      (spec, index): [number, "receive", number] => [
        2 + index,
        "receive",
        spec.addressIndex,
      ],
    ),
  ];

  const signedCreation = await deps.sign({
    unsignedHex: binToHex(encodeTransaction(creation.transaction)),
    sourceOutputs: creation.sourceOutputs,
    inputPaths: fullInputPaths,
    broadcast: true,
    userPrompt: "Create subscription (2 of 2)",
  });
  const txid = binToHex(hashTransactionUiOrder(hexToBin(signedCreation)));
  if (txid.length !== 64) {
    throw new Error("The wallet did not return a valid creation transaction.");
  }

  await deps.discover({ txid, stateCategory, assetType: "token" });
  if (terms.planId !== undefined && deps.link !== undefined) {
    await deps.link(stateCategory, terms.planId);
  }

  return { stateCategory, txid, covenantAddress: creation.covenantAddress };
}

/** Re-export so callers can build a prepared-tx-shaped object for tests. */
export type { PreparedTransaction };