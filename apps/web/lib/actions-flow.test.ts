import { describe, expect, it, vi } from "vitest";
import { binToHex, decodeTransaction, hashTransactionUiOrder, hexToBin } from "@bitauth/libauth";
import {
  covenantLock,
  decodeCommitment,
  encodeCommitment as encodeState,
  reverseCategory,
  type SubscriptionState,
} from "shared";
import type { ElectrumUtxo } from "@/lib/electrum";
import type { WalletUtxo } from "@/lib/txserver";
import type { DerivedAddress } from "@/components/wallet-provider";
import { runTokenAction, type ActionContext } from "./actions-flow";

const T = 1_764_000_000;
const DAY = 86_400;
const STATE_CAT = "0123456789abcdef".repeat(4);
const FUNDS_CAT = "fedcba9876543210".repeat(4);
const CO_TXID = "a1".repeat(32);
const SUPPORTER_PKH = "11".repeat(20);
const SUPPORTER_LOCK = "76a914" + SUPPORTER_PKH + "88ac";
const SUPPORTER_ADDR = "bitcoincash:qsupporter";
const COVENANT = covenantLock(STATE_CAT);

const ADDRESSES: DerivedAddress[] = [
  { index: 0, address: SUPPORTER_ADDR, lockingBytecode: SUPPORTER_LOCK, pkh: SUPPORTER_PKH, pubkey: new Uint8Array() },
];

function state(over: Partial<SubscriptionState> = {}): SubscriptionState {
  return {
    supporterPkh: hexToBin(SUPPORTER_PKH),
    supporteePkh: new Uint8Array(20).fill(0x22),
    servicePkh: new Uint8Array(20).fill(0x33),
    amount: 10n,
    amountNext: 10n,
    period: DAY,
    periodNext: DAY,
    lastPeriodTime: T,
    mode: 1,
    fundsCategory: hexToBin(reverseCategory(FUNDS_CAT)),
    ...over,
  };
}

/** The covenant UTXOs as our Electrum server reports them. */
function chainUtxos(current: SubscriptionState, escrow: bigint): ElectrumUtxo[] {
  return [
    { txid: CO_TXID, vout: 0, satoshis: 20_000n, height: 1, category: FUNDS_CAT, amount: escrow },
    {
      txid: CO_TXID,
      vout: 1,
      satoshis: 20_000n,
      height: 1,
      category: STATE_CAT,
      amount: 0n,
      nft: { capability: "mutable", commitment: binToHex(encodeState(current)) },
    },
  ];
}

function walletUtxo(over: Partial<WalletUtxo> = {}): WalletUtxo {
  return {
    txid: "c3".repeat(32),
    vout: 0,
    satoshis: "1000000",
    lockingBytecode: SUPPORTER_LOCK,
    address: SUPPORTER_ADDR,
    ...over,
  };
}

function makeContext(utxos: ElectrumUtxo[]): {
  context: ActionContext;
  broadcast: ReturnType<typeof vi.fn>;
  sign: ReturnType<typeof vi.fn>;
} {
  const broadcast = vi.fn(async (hex: string) => binToHex(hashTransactionUiOrder(hexToBin(hex))));
  const sign = vi.fn(async (request: { unsignedHex: string }) => request.unsignedHex);
  return {
    context: {
      chain: {
        listUnspent: vi.fn(async () => utxos),
        broadcast,
      },
      wallet: { addresses: ADDRESSES, sign },
      now: T + DAY,
    },
    broadcast,
    sign,
  };
}

describe("runTokenAction — fund", () => {
  it("reads the covenant over Electrum, builds, signs and broadcasts (no prepare call)", async () => {
    const { context, broadcast, sign } = makeContext(chainUtxos(state(), 101n));
    const result = await runTokenAction(context, {
      stateCategory: STATE_CAT,
      fundsCategory: FUNDS_CAT,
      action: "fund",
      walletUtxos: [
        walletUtxo({ txid: "d4".repeat(32), token: { category: FUNDS_CAT, amount: "40" } }),
        walletUtxo(),
      ],
    });

    // The chain read + broadcast went over the injected Electrum client.
    expect(context.chain.listUnspent).toHaveBeenCalledWith(COVENANT);
    expect(broadcast).toHaveBeenCalledTimes(1);
    // The wallet signed exactly the builder's tx (the app built what it signed).
    const request = sign.mock.calls[0]![0] as {
      unsignedHex: string;
      inputPaths: Array<[number, "receive", number]>;
    };
    expect(request.unsignedHex).toBe(broadcast.mock.calls[0]![0]);
    expect(request.inputPaths).toContainEqual([2, "receive", 0]);
    // The escrow grew by the top-up.
    expect(result.escrow).toBe(141n);
    expect(result.txid).toMatch(/^[0-9a-f]{64}$/);
  });

  it("rejects when the wallet holds no matching token", async () => {
    const { context } = makeContext(chainUtxos(state(), 101n));
    await expect(
      runTokenAction(context, {
        stateCategory: STATE_CAT,
        fundsCategory: FUNDS_CAT,
        action: "fund",
        walletUtxos: [walletUtxo()],
      }),
    ).rejects.toThrow(/no matching token/);
  });

  it("rejects when the wallet holds no BCH to pay the fee", async () => {
    const { context } = makeContext(chainUtxos(state(), 101n));
    await expect(
      runTokenAction(context, {
        stateCategory: STATE_CAT,
        fundsCategory: FUNDS_CAT,
        action: "fund",
        walletUtxos: [walletUtxo({ token: { category: FUNDS_CAT, amount: "40" } })],
      }),
    ).rejects.toThrow(/BCH to pay the network fee/);
  });
});

describe("runTokenAction — withdraw", () => {
  it("settles and pays the supporter, building and broadcasting in the app", async () => {
    const { context, broadcast } = makeContext(chainUtxos(state(), 101n));
    const result = await runTokenAction(context, {
      stateCategory: STATE_CAT,
      fundsCategory: FUNDS_CAT,
      action: "withdraw",
      walletUtxos: [walletUtxo(), walletUtxo({ txid: "e5".repeat(32) })],
    });
    expect(broadcast).toHaveBeenCalledTimes(1);
    // At T + DAY, n = 1, m = 1 → retained = (20 − 10) + 1 = 11.
    expect(result.escrow).toBe(11n);
  });

  it("rejects a funds category that no longer matches the covenant", async () => {
    const { context } = makeContext(chainUtxos(state(), 101n));
    await expect(
      runTokenAction(context, {
        stateCategory: STATE_CAT,
        fundsCategory: "00".repeat(32),
        action: "withdraw",
        walletUtxos: [walletUtxo()],
      }),
    ).rejects.toThrow(/token category changed/);
  });
});

describe("runTokenAction — reactivate", () => {
  it("rejects a funded (not paused) subscription", async () => {
    const { context } = makeContext(chainUtxos(state(), 101n));
    await expect(
      runTokenAction(context, {
        stateCategory: STATE_CAT,
        fundsCategory: FUNDS_CAT,
        action: "reactivate",
        walletUtxos: [
          walletUtxo({ txid: "f1".repeat(32), token: { category: FUNDS_CAT, amount: "20" } }),
          walletUtxo(),
        ],
      }),
    ).rejects.toThrow(/rejected while funded/);
  });

  it("reactivates a paused subscription and broadcasts the promoted state", async () => {
    const { context, broadcast } = makeContext(chainUtxos(state(), 2n));
    const result = await runTokenAction(context, {
      stateCategory: STATE_CAT,
      fundsCategory: FUNDS_CAT,
      action: "reactivate",
      walletUtxos: [
        walletUtxo({ txid: "f1".repeat(32), token: { category: FUNDS_CAT, amount: "20" } }),
        walletUtxo(),
      ],
    });
    expect(broadcast).toHaveBeenCalledTimes(1);
    expect(result.nextState.lastPeriodTime).toBe(T + DAY);
  });
});

/** The other party's presence input (a P2PKH UTXO the supporter can see). */
const COUNTERPARTY = {
  txid: "f6".repeat(32),
  vout: 0,
  satoshis: 1_000_000n,
  lockingBytecode: "76a914" + "22".repeat(20) + "88ac",
};

/** Signable input count / outpoints of a signed tx (decoded). */
function decodedInputs(hex: string) {
  const decoded = decodeTransaction(hexToBin(hex));
  if (typeof decoded === "string") throw new Error(decoded);
  return decoded.inputs.map(
    (input) => `${binToHex(input.outpointTransactionHash)}:${input.outpointIndex}`,
  );
}

describe("runTokenAction — modify (two-signature)", () => {
  it("builds a mutual tx with both parties' presence inputs, signs, and does not broadcast alone", async () => {
    const { context, broadcast, sign } = makeContext(chainUtxos(state(), 101n));
    const result = await runTokenAction(context, {
      stateCategory: STATE_CAT,
      fundsCategory: FUNDS_CAT,
      action: "modify",
      terms: { amountNext: 20n, periodNext: DAY },
      counterpartyInput: COUNTERPARTY,
      walletUtxos: [walletUtxo()],
    });

    // The app never broadcasts a two-signature tx on its own.
    expect(broadcast).not.toHaveBeenCalled();
    expect(result.txid).toBeNull();
    // The wallet signed the tx the app built.
    const request = sign.mock.calls[0]![0] as { unsignedHex: string };
    expect(result.signedHex).toBe(request.unsignedHex);

    // Both presence inputs are in the tx (the supporter's + the counterparty's).
    const outpoints = decodedInputs(result.signedHex!);
    expect(outpoints).toHaveLength(4); // state, escrow, supporter presence, counterparty
    expect(outpoints).toContain(`${COUNTERPARTY.txid}:${COUNTERPARTY.vout}`);
    expect(outpoints).toContain(`${walletUtxo().txid}:0`);
    // This wallet signs only its own input(s); the counterparty signs theirs.
    expect((request as unknown as { inputPaths: unknown[] }).inputPaths).toEqual([[2, "receive", 0]]);

    // The new terms landed on the state output.
    const decoded = decodeTransaction(hexToBin(result.signedHex!));
    if (typeof decoded === "string") throw new Error(decoded);
    const stateOut = decoded.outputs.find((o) => o.token?.nft !== undefined);
    const next = decodeCommitment(stateOut!.token!.nft!.commitment);
    expect(next.amountNext).toBe(20n);
    expect(next.periodNext).toBe(DAY);
  });

  it("rejects a modify without the counterparty's presence input", async () => {
    const { context } = makeContext(chainUtxos(state(), 101n));
    await expect(
      runTokenAction(context, {
        stateCategory: STATE_CAT,
        fundsCategory: FUNDS_CAT,
        action: "modify",
        terms: { amountNext: 20n, periodNext: DAY },
        walletUtxos: [walletUtxo()],
      }),
    ).rejects.toThrow(/mutual consent/);
  });
});

describe("runTokenAction — migrate (two-signature)", () => {
  const NEW_CAT = "a1b2c3d4".repeat(8);

  it("builds a mutual migrate with new-asset funding + both presence inputs and does not broadcast alone", async () => {
    const { context, broadcast, sign } = makeContext(chainUtxos(state(), 101n));
    const result = await runTokenAction(context, {
      stateCategory: STATE_CAT,
      fundsCategory: FUNDS_CAT,
      action: "migrate",
      migrate: { newFundsCategory: NEW_CAT, newAmount: 10n, newAmountNext: 10n },
      counterpartyInput: COUNTERPARTY,
      walletUtxos: [
        walletUtxo({ txid: "e7".repeat(32), token: { category: NEW_CAT, amount: "20" } }),
        walletUtxo(),
      ],
    });

    expect(broadcast).not.toHaveBeenCalled();
    expect(result.txid).toBeNull();
    const request = sign.mock.calls[0]![0] as {
      unsignedHex: string;
      inputPaths: Array<[number, "receive", number]>;
    };
    expect(result.signedHex).toBe(request.unsignedHex);

    // state, escrow, new-asset funding, this party's presence, the counterparty.
    const outpoints = decodedInputs(result.signedHex!);
    expect(outpoints).toHaveLength(5);
    expect(outpoints).toContain(`${COUNTERPARTY.txid}:${COUNTERPARTY.vout}`);
    // This wallet signs its funding + presence inputs; the counterparty signs theirs.
    expect(request.inputPaths).toEqual([
      [2, "receive", 0],
      [3, "receive", 0],
    ]);

    // The state output carries the new funds category.
    const decoded = decodeTransaction(hexToBin(result.signedHex!));
    if (typeof decoded === "string") throw new Error(decoded);
    const stateOut = decoded.outputs.find((o) => o.token?.nft !== undefined);
    const next = decodeCommitment(stateOut!.token!.nft!.commitment);
    expect(binToHex(next.fundsCategory)).toBe(reverseCategory(NEW_CAT));
  });

  it("rejects a migrate when the wallet holds no new-category token", async () => {
    const { context } = makeContext(chainUtxos(state(), 101n));
    await expect(
      runTokenAction(context, {
        stateCategory: STATE_CAT,
        fundsCategory: FUNDS_CAT,
        action: "migrate",
        migrate: { newFundsCategory: NEW_CAT, newAmount: 10n, newAmountNext: 10n },
        counterpartyInput: COUNTERPARTY,
        walletUtxos: [walletUtxo()],
      }),
    ).rejects.toThrow(/matching token to fund the new category/);
  });
});

describe("decode parity", () => {
  it("the state the app reads is the covenant's own commitment", () => {
    const current = state();
    const [escrow, nft] = chainUtxos(current, 101n);
    expect(decodeCommitment(hexToBin(nft!.nft!.commitment))).toEqual(current);
    expect(encodeState(decodeCommitment(hexToBin(nft!.nft!.commitment)))).toEqual(
      hexToBin(nft!.nft!.commitment),
    );
    expect(escrow!.amount).toBe(101n);
  });
});
