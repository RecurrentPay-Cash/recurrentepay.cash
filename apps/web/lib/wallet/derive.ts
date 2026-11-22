/**
 * Wallet identity helpers.
 *
 * WizardConnect hands the dapp BIP32 xpubs; the dapp derives pubkeys locally
 * (`manager.getPubkey(childIndex, index)`). A party's on-chain identity is its
 * **pkh** = `hash160(pubkey)` — the same value the covenant stores — so the web
 * never needs a network round-trip to identify a party.
 */
import {
  binToHex,
  CashAddressNetworkPrefix,
  CashAddressType,
  decodeCashAddress,
  encodeCashAddress,
  hash160,
} from "@bitauth/libauth";
import type { BchNetwork } from "@/lib/config";

/** The cashaddr network prefix for a network. */
export function networkPrefix(network: BchNetwork): CashAddressNetworkPrefix {
  switch (network) {
    case "testnet":
      return CashAddressNetworkPrefix.testnet;
    case "regtest":
      return CashAddressNetworkPrefix.regtest;
    default:
      return CashAddressNetworkPrefix.mainnet;
  }
}

/** `pkh` (40-char lowercase hex) from a compressed public key. */
export function pkhFromPubkey(pubkey: Uint8Array): string {
  return binToHex(hash160(pubkey));
}

/** The P2PKH cashaddr for a compressed public key. */
export function addressFromPubkey(
  pubkey: Uint8Array,
  network: BchNetwork,
): string {
  const pkh = hash160(pubkey);
  const encoded = encodeCashAddress({
    prefix: networkPrefix(network),
    type: CashAddressType.p2pkh,
    payload: pkh,
  });
  // libauth v3 returns `{ address }` (or an error object); the caller needs the
  // cashaddr string.
  if (typeof encoded === "string") return encoded;
  if (typeof encoded === "object" && encoded !== null && "address" in encoded) {
    return (encoded as { address: string }).address;
  }
  throw new Error("failed to encode cash address");
}

/** Decode a cashaddr to its pkh hex, or `null` when it is not a valid P2PKH. */
export function pkhFromAddress(address: string): string | null {
  const decoded = decodeCashAddress(address);
  if (typeof decoded === "string") return null;
  if (decoded.type !== CashAddressType.p2pkh) return null;
  return binToHex(decoded.payload);
}

/** True when `address` is a valid P2PKH cashaddr on any network. */
export function isP2pkhAddress(address: string): boolean {
  return pkhFromAddress(address) !== null;
}

/** The P2PKH locking bytecode (`76a914<pkh>88ac`) for a compressed pubkey. */
export function p2pkhLockingBytecode(pubkey: Uint8Array): string {
  return "76a914" + pkhFromPubkey(pubkey) + "88ac";
}

/** The P2PKH locking bytecode for a 20-byte pkh hex. */
export function p2pkhLockFromPkh(pkhHex: string): string {
  return "76a914" + pkhHex.toLowerCase() + "88ac";
}
