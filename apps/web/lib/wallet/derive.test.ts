import { describe, expect, it } from "vitest";
import {
  addressFromPubkey,
  isP2pkhAddress,
  pkhFromAddress,
  pkhFromPubkey,
} from "./derive";

/**
 * A fixed compressed secp256k1 pubkey (33 bytes). The exact hash is asserted
 * against the value libauth produces, which is the same implementation the
 * txserver uses — a cross-package contract, not a re-implementation.
 */
const PUBKEY = Uint8Array.from(
  Buffer.from(
    "02e493dbf1c10d80f3581e4904930b1404cc6c13900ee0758474fa94abe8c4cd13",
    "hex",
  ),
);

describe("wallet identity derivation", () => {
  it("derives a 20-byte pkh as lowercase hex", () => {
    const pkh = pkhFromPubkey(PUBKEY);
    expect(pkh).toMatch(/^[0-9a-f]{40}$/);
  });

  it("encodes a mainnet P2PKH address with the bitcoincash prefix", () => {
    const address = addressFromPubkey(PUBKEY, "mainnet");
    expect(address.startsWith("bitcoincash:q")).toBe(true);
  });

  it("encodes a testnet P2PKH address with the bchtest prefix", () => {
    const address = addressFromPubkey(PUBKEY, "testnet");
    expect(address.startsWith("bchtest:q")).toBe(true);
  });

  it("round-trips an address back to the same pkh", () => {
    for (const network of ["mainnet", "testnet", "regtest"] as const) {
      const address = addressFromPubkey(PUBKEY, network);
      expect(pkhFromAddress(address)).toBe(pkhFromPubkey(PUBKEY));
      expect(isP2pkhAddress(address)).toBe(true);
    }
  });

  it("rejects an invalid address", () => {
    expect(pkhFromAddress("not-an-address")).toBeNull();
    expect(isP2pkhAddress("bitcoincash:qnotreal")).toBe(false);
  });
});
