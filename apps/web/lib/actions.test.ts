import { describe, expect, it } from "vitest";
import { CashAddressType, encodeCashAddress, hexToBin } from "@bitauth/libauth";
import type { WalletUtxo } from "@/lib/txserver";
import {
  assertSigned,
  inputPathsFor,
  selectBchInput,
  selectTokenInput,
  selectTokenInputs,
  toCovenantUtxo,
  toSpendInput,
  walletInputs,
  type WalletInput,
} from "./actions";
import type { DerivedAddress } from "@/components/wallet-provider";

const PKH0 = "00".repeat(20);
const PKH1 = "11".repeat(20);
const LOCK0 = "76a914" + PKH0 + "88ac";
const LOCK1 = "76a914" + PKH1 + "88ac";

const ADDRESSES: DerivedAddress[] = [
  { index: 0, address: cashaddr(PKH0), lockingBytecode: LOCK0, pkh: PKH0, pubkey: new Uint8Array() },
  { index: 1, address: cashaddr(PKH1), lockingBytecode: LOCK1, pkh: PKH1, pubkey: new Uint8Array() },
];

function utxo(overrides: Partial<WalletUtxo> = {}): WalletUtxo {
  return {
    txid: "aa",
    vout: 0,
    satoshis: "1000",
    lockingBytecode: LOCK0,
    address: ADDRESSES[0]!.address,
    ...overrides,
  };
}

function input(addressIndex = 0, overrides: Partial<WalletUtxo> = {}): WalletInput {
  return { utxo: utxo(overrides), addressIndex };
}

describe("wallet action input selection", () => {
  it("pairs UTXOs with the derived address index by pkh", () => {
    const inputs = walletInputs(
      [
        utxo({ address: ADDRESSES[0]!.address, lockingBytecode: LOCK0 }),
        utxo({ address: ADDRESSES[1]!.address, lockingBytecode: LOCK1 }),
        utxo({ txid: "dd", address: cashaddr("22".repeat(20)) }),
      ],
      ADDRESSES,
    );
    expect(inputs).toHaveLength(2);
    expect(inputs[0]!.addressIndex).toBe(0);
    expect(inputs[1]!.addressIndex).toBe(1);
  });

  it("matches by locking bytecode when the address prefix differs (mainnet)", () => {
    const inputs = walletInputs(
      [utxo({ address: "bchtest:qnotavalidaddress", lockingBytecode: LOCK1 })],
      ADDRESSES,
    );
    expect(inputs).toHaveLength(1);
    expect(inputs[0]!.addressIndex).toBe(1);
  });

  it("selects a plain BCH input and ignores token inputs", () => {
    const tokenInput = input(0, {
      token: { category: "cc", amount: "500" },
    });
    const bchInput = input(1);
    expect(selectBchInput([tokenInput, bchInput])?.addressIndex).toBe(1);
    expect(selectBchInput([tokenInput])).toBeNull();
  });

  it("selects a token input by category and minimum amount", () => {
    const inputs = [
      input(0, { token: { category: "AA", amount: "100" } }),
      input(1, { token: { category: "aa", amount: "5000" } }),
    ];
    expect(selectTokenInput(inputs, "aA", 1000n)?.addressIndex).toBe(1);
    expect(selectTokenInput(inputs, "aa", 9000n)).toBeNull();
    expect(selectTokenInput(inputs, "bb")).toBeNull();
  });

  it("accumulates several token inputs until the minimum is met", () => {
    const inputs = [
      input(0, { txid: "01", token: { category: "aa", amount: "100" } }),
      input(1, { txid: "02", token: { category: "aa", amount: "200" } }),
      input(2, { txid: "03", token: { category: "aa", amount: "400" } }),
    ];
    expect(selectTokenInputs(inputs, "aa", 350n).map((i) => i.utxo.txid)).toEqual(["01", "02", "03"]);
    expect(selectTokenInputs(inputs, "aa", 50n)).toHaveLength(1);
    expect(selectTokenInputs(inputs, "aa", 1000n)).toEqual([]);
  });

  it("adapts a wallet UTXO to the shared builder's spend input", () => {
    expect(
      toSpendInput(
        utxo({ satoshis: "2000", token: { category: "cc", amount: "500" } }),
      ),
    ).toEqual({
      txid: "aa",
      vout: 0,
      satoshis: 2000n,
      lockingBytecode: LOCK0,
      token: { category: "cc", amount: 500n },
    });
  });

  it("adapts an Electrum UTXO to a covenant UTXO (display categories)", () => {
    expect(
      toCovenantUtxo(
        {
          txid: "ab".repeat(32),
          vout: 1,
          satoshis: 1000n,
          height: 10,
          category: "cc".repeat(32),
          amount: 500n,
          nft: { capability: "mutable", commitment: "ff" },
        },
        LOCK0,
      ),
    ).toEqual({
      txid: "ab".repeat(32),
      vout: 1,
      satoshis: 1000n,
      lockingBytecode: LOCK0,
      token: {
        category: "cc".repeat(32),
        amount: 500n,
        nft: { capability: "mutable", commitment: "ff" },
      },
    });
  });
});

describe("inputPathsFor", () => {
  it("maps a signable input's pkh back to the derived receive index", () => {
    expect(
      inputPathsFor(
        {
          signableInputs: [
            { index: 2, lockingBytecode: LOCK1, satoshis: "1", address: "" },
            { index: 3, lockingBytecode: LOCK0, satoshis: "1", address: "" },
          ],
        },
        ADDRESSES,
      ),
    ).toEqual([
      [2, "receive", 1],
      [3, "receive", 0],
    ]);
  });

  it("skips inputs this wallet does not own (e.g. a counterparty's) instead of guessing", () => {
    expect(
      inputPathsFor(
        {
          signableInputs: [
            { index: 2, lockingBytecode: LOCK1, satoshis: "1", address: "" },
            // Not one of this wallet's pkhs — the counterparty's presence input.
            { index: 3, lockingBytecode: "76a914" + "99".repeat(20) + "88ac", satoshis: "1", address: "" },
          ],
        },
        ADDRESSES,
      ),
    ).toEqual([[2, "receive", 1]]);
  });
});

describe("assertSigned", () => {
  it("accepts a signed transaction hex", () => {
    expect(assertSigned("0100" + "ab".repeat(30))).toBe("0100" + "ab".repeat(30));
  });

  it("rejects an empty or non-hex wallet reply", () => {
    expect(() => assertSigned("")).toThrow(/signed transaction/);
    expect(() => assertSigned("zz")).toThrow(/signed transaction/);
  });
});

function cashaddr(pkhHex: string): string {
  const encoded = encodeCashAddress({
    prefix: "bchtest",
    type: CashAddressType.p2pkh,
    payload: hexToBin(pkhHex),
  });
  return typeof encoded === "string"
    ? encoded
    : (encoded as { address: string }).address;
}
