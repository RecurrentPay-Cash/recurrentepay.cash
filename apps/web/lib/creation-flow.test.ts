import { describe, expect, it, vi } from "vitest";
import { hashTransactionUiOrder, hexToBin, binToHex } from "@bitauth/libauth";
import { createSubscriptionFlow, type CreationFlowDeps } from "./creation-flow";
import type { DerivedAddress } from "@/components/wallet-provider";
import type { WalletUtxo } from "@/lib/txserver";

const SUPPORTER_PKH = "11".repeat(20);
const SUPPORTER_LOCK = "76a914" + SUPPORTER_PKH + "88ac";
const ADDRESS = "bchtest:qsupporter";
const FUNDS_CAT = "ab".repeat(32);

const ADDRESSES: DerivedAddress[] = [
  { index: 0, address: ADDRESS, lockingBytecode: SUPPORTER_LOCK, pkh: SUPPORTER_PKH, pubkey: new Uint8Array() },
];

function bchUtxo(overrides: Partial<WalletUtxo> = {}): WalletUtxo {
  return {
    txid: "aa".repeat(32),
    vout: 0,
    satoshis: "100000",
    lockingBytecode: SUPPORTER_LOCK,
    address: ADDRESS,
    ...overrides,
  };
}

const TOKEN_UTXO: WalletUtxo = bchUtxo({
  txid: "bb".repeat(32),
  satoshis: "2000",
  token: { category: FUNDS_CAT, amount: "500000" },
});

function makeDeps(overrides: Partial<CreationFlowDeps> = {}): {
  deps: CreationFlowDeps;
  signedPrompts: string[];
} {
  const signedPrompts: string[] = [];
  const deps: CreationFlowDeps = {
    walletUtxos: async () => [
      bchUtxo(),
      bchUtxo({ txid: "cc".repeat(32), satoshis: "50000" }),
      TOKEN_UTXO,
    ],
    addresses: ADDRESSES,
    network: "testnet",
    // A wallet would return a real signature; the flow needs decodable bytes for
    // the carrier and a matching txid for the creation. The app broadcasts over
    // Electrum WSS, so the stub returns the txid it would receive.
    signAndBroadcast: async (request) => {
      signedPrompts.push(request.userPrompt ?? "");
      const signedHex = request.unsignedHex;
      return {
        signedHex,
        txid: binToHex(hashTransactionUiOrder(hexToBin(signedHex))),
      };
    },
    discover: vi.fn(async () => ({ ok: true })),
    link: vi.fn(async () => ({ ok: true })),
    now: 1_700_000_000,
    ...overrides,
  };
  return { deps, signedPrompts };
}

describe("createSubscriptionFlow", () => {
  it("builds carrier → creation and registers the subscription", async () => {
    const { deps, signedPrompts } = makeDeps();
    const result = await createSubscriptionFlow(deps, {
      supporterPkh: SUPPORTER_PKH,
      supporteePkh: "22".repeat(20),
      servicePkh: "33".repeat(20),
      amount: 1000n,
      period: 30 * 86_400,
      mode: 1,
      fundsCategory: FUNDS_CAT,
      planId: 7,
    });

    expect(signedPrompts).toEqual([
      "Create subscription (1 of 2)",
      "Create subscription (2 of 2)",
    ]);
    expect(result.stateCategory).toMatch(/^[0-9a-f]{64}$/);
    expect(result.covenantAddress.startsWith("bchtest:")).toBe(true);
    expect(deps.discover).toHaveBeenCalledWith(
      expect.objectContaining({ stateCategory: result.stateCategory, assetType: "token" }),
    );
    expect(deps.link).toHaveBeenCalledWith(result.stateCategory, 7);
  });

  it("throws when the wallet holds no BCH", async () => {
    const { deps } = makeDeps({ walletUtxos: async () => [TOKEN_UTXO] });
    await expect(
      createSubscriptionFlow(deps, {
        supporterPkh: SUPPORTER_PKH,
        supporteePkh: "22".repeat(20),
        servicePkh: "33".repeat(20),
        amount: 1000n,
        period: 30 * 86_400,
        mode: 1,
        fundsCategory: FUNDS_CAT,
      }),
    ).rejects.toThrow(/no BCH/);
  });

  it("throws when the wallet holds no matching token", async () => {
    const { deps } = makeDeps({
      walletUtxos: async () => [bchUtxo(), bchUtxo({ txid: "cc".repeat(32), satoshis: "50000" })],
    });
    await expect(
      createSubscriptionFlow(deps, {
        supporterPkh: SUPPORTER_PKH,
        supporteePkh: "22".repeat(20),
        servicePkh: "33".repeat(20),
        amount: 1000n,
        period: 30 * 86_400,
        mode: 1,
        fundsCategory: FUNDS_CAT,
      }),
    ).rejects.toThrow(/tokens to fund/);
  });

  it("requires a connected wallet", async () => {
    const { deps } = makeDeps();
    await expect(
      createSubscriptionFlow(deps, {
        supporterPkh: "",
        supporteePkh: "22".repeat(20),
        servicePkh: "33".repeat(20),
        amount: 1000n,
        period: 30 * 86_400,
        mode: 1,
        fundsCategory: FUNDS_CAT,
      }),
    ).rejects.toThrow(/Connect a wallet/);
  });
});
