import { describe, expect, it } from "vitest";
import { CashAddressType, encodeCashAddress, hexToBin } from "@bitauth/libauth";
import type { WalletUtxo } from "@/lib/txserver";
import {
  assertPrepared,
  inputPathsFor,
  selectBchInput,
  selectTokenInput,
  walletInputs,
  type WalletInput,
} from "./actions";
import type { DerivedAddress } from "@/components/wallet-provider";

const PKH0 = "00".repeat(20);
const PKH1 = "11".repeat(20);
const LOCK0 = "76a914" + PKH0 + "88ac";
const LOCK1 = "76a914" + PKH1 + "88ac";

const ADDRESSES: DerivedAddress[] = [
  { index: 0, address: cashaddr(PKH0), pkh: PKH0, pubkey: new Uint8Array() },
  { index: 1, address: cashaddr(PKH1), pkh: PKH1, pubkey: new Uint8Array() },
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
    // The txserver currently encodes `bchtest:` even for a mainnet pkh.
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

  it("rejects a prepare response without sourceOutputs", () => {
    expect(() =>
      assertPrepared({
        unsignedHex: "00",
        signableInputs: [{ inputIndex: 0, address: "x" }],
        sourceOutputs: [],
      }),
    ).toThrow(/sourceOutputs/);
  });

  it("rejects a prepare response without an unsigned tx", () => {
    expect(() =>
      assertPrepared({
        unsignedHex: "",
        signableInputs: [],
        sourceOutputs: [{}],
      }),
    ).toThrow(/unsigned transaction/);
  });

  it("builds inputPaths from signable inputs", () => {
    expect(
      inputPathsFor({
        unsignedHex: "00",
        sourceOutputs: [{}],
        signableInputs: [
          { inputIndex: 0, address: "a", addressIndex: 2 },
          { inputIndex: 3, address: "b" },
        ],
      }),
    ).toEqual([
      [0, "receive", 2],
      [3, "receive", 0],
    ]);
  });

  it("maps a signable input address to the derived receive index by pkh", () => {
    const addresses: DerivedAddress[] = [
      {
        index: 0,
        address: cashaddr("11".repeat(20)),
        pkh: "11".repeat(20),
        pubkey: new Uint8Array(),
      },
      {
        index: 4,
        address: cashaddr("44".repeat(20)),
        pkh: "44".repeat(20),
        pubkey: new Uint8Array(),
      },
    ];
    expect(
      inputPathsFor(
        {
          unsignedHex: "00",
          sourceOutputs: [{}],
          signableInputs: [
            { inputIndex: 0, address: cashaddr("44".repeat(20)) },
            { inputIndex: 1, address: cashaddr("11".repeat(20)) },
          ],
        },
        addresses,
      ),
    ).toEqual([
      [0, "receive", 4],
      [1, "receive", 0],
    ]);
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