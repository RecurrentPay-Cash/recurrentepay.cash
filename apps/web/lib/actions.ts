/**
 * Wallet-signed action plumbing (add-app-side-tx task 3.2).
 *
 * Every state-mutating covenant action now follows one shape, entirely in the app:
 *
 *   read the covenant from Electrum-over-WSS → plan + build the unsigned tx with
 *   the **shared builder** (`shared` package) → the wallet signs via WizardConnect
 *   (`inputPaths` from `sourceOutputs`/`signableInputs`) → broadcast directly over
 *   the same Electrum WebSocket.
 *
 * There is no `prepare/*` round-trip and no server-side signer. The helpers here
 * select the caller's UTXOs, derive WizardConnect `inputPaths`, and adapt the
 * shared builder's inputs. Pure and unit-tested.
 */
import type { SpendInput, SignableInput, UnsignedActionTx } from "shared";
import type { WalletUtxo } from "@/lib/txserver";
import type { DerivedAddress } from "@/components/wallet-provider";
import type { ElectrumUtxo } from "@/lib/electrum";
import { pkhFromAddress } from "@/lib/wallet/derive";

/** A wallet UTXO paired with the HD receive index it belongs to. */
export interface WalletInput {
  utxo: WalletUtxo;
  addressIndex: number;
}

/**
 * The pkh inside a P2PKH locking bytecode (`76a914<pkh>88ac`), or null.
 * Used when an address string uses a different network prefix than the app.
 */
export function pkhFromP2pkhLock(lockingBytecode: string): string | null {
  const normalized = lockingBytecode.toLowerCase();
  if (
    normalized.length !== 50 ||
    !normalized.startsWith("76a914") ||
    !normalized.endsWith("88ac")
  ) {
    return null;
  }
  return normalized.slice(6, 46);
}

/** Pair UTXOs with the derived address indices the app knows (matched by pkh). */
export function walletInputs(
  utxos: WalletUtxo[],
  addresses: DerivedAddress[],
): WalletInput[] {
  const indexByPkh = new Map(
    addresses.map((address) => [address.pkh.toLowerCase(), address.index]),
  );
  return utxos.flatMap((utxo) => {
    const pkh =
      pkhFromAddress(utxo.address) ?? pkhFromP2pkhLock(utxo.lockingBytecode);
    const addressIndex = pkh === null ? undefined : indexByPkh.get(pkh);
    return addressIndex === undefined ? [] : [{ utxo, addressIndex }];
  });
}

/** Select a plain BCH input (presence / fee input for withdrawals). */
export function selectBchInput(inputs: WalletInput[]): WalletInput | null {
  return inputs.find((input) => input.utxo.token === undefined || input.utxo.token === null) ?? null;
}

/** Select a token input of the given category covering at least `minAmount`. */
export function selectTokenInput(
  inputs: WalletInput[],
  category: string,
  minAmount: bigint = 0n,
): WalletInput | null {
  const wanted = category.toLowerCase();
  return (
    inputs.find(
      (input) =>
        input.utxo.token !== undefined &&
        input.utxo.token !== null &&
        input.utxo.token.category.toLowerCase() === wanted &&
        BigInt(input.utxo.token.amount) >= minAmount,
    ) ?? null
  );
}

/** Select every token input of the given category (for a multi-UTXO amount). */
export function selectTokenInputs(
  inputs: WalletInput[],
  category: string,
  minAmount: bigint = 0n,
): WalletInput[] {
  const wanted = category.toLowerCase();
  const picked: WalletInput[] = [];
  let total = 0n;
  for (const input of inputs) {
    if (input.utxo.token === undefined || input.utxo.token === null) continue;
    if (input.utxo.token.category.toLowerCase() !== wanted) continue;
    picked.push(input);
    total += BigInt(input.utxo.token.amount);
    if (total >= minAmount) break;
  }
  return total >= minAmount ? picked : [];
}

/** The shared builder's input shape for a wallet UTXO. */
export function toSpendInput(utxo: WalletUtxo): SpendInput {
  return {
    txid: utxo.txid,
    vout: utxo.vout,
    satoshis: BigInt(utxo.satoshis),
    lockingBytecode: utxo.lockingBytecode,
    ...(utxo.token === undefined || utxo.token === null
      ? {}
      : { token: { category: utxo.token.category, amount: BigInt(utxo.token.amount) } }),
  };
}

/** The chain (`ElectrumUtxo`) → a covenant UTXO (`UtxoLike`) for the shared builder. */
export function toCovenantUtxo(
  utxo: ElectrumUtxo,
  lockingBytecode: string,
): {
  txid: string;
  vout: number;
  satoshis: bigint;
  lockingBytecode: string;
  token?: {
    category: string;
    amount: bigint;
    nft?: { capability: "none" | "mutable" | "minting"; commitment: string };
  };
} {
  return {
    txid: utxo.txid,
    vout: utxo.vout,
    satoshis: utxo.satoshis,
    lockingBytecode,
    ...(utxo.category === undefined
      ? {}
      : {
          token: {
            category: utxo.category,
            amount: utxo.amount ?? 0n,
            ...(utxo.nft === undefined ? {} : { nft: utxo.nft }),
          },
        }),
  };
}

/**
 * Build WizardConnect `inputPaths` for a signed action.
 *
 * The shared builder returns each signable input's **index** and P2PKH
 * `lockingBytecode` (never the wallet's HD index). The app maps that input's pkh
 * back to the derived receive index; an unmatched input falls back to 0 (the
 * primary receive address).
 */
export function inputPathsFor(
  built: Pick<UnsignedActionTx, "signableInputs">,
  addresses: DerivedAddress[] = [],
): Array<[number, "receive", number]> {
  const indexByPkh = new Map(addresses.map((address) => [address.pkh.toLowerCase(), address.index]));
  const paths: Array<[number, "receive", number]> = [];
  for (const input of built.signableInputs) {
    const pkh = pkhFromP2pkhLock(input.lockingBytecode);
    // Only this wallet's inputs get a path (it signs its own; a counterparty signs
    // theirs when the partially-signed tx reaches them). Never guess a path for an
    // input we do not own — a wrong key would fail signing confusingly.
    if (pkh === null) continue;
    const addressIndex = indexByPkh.get(pkh);
    if (addressIndex === undefined) continue;
    paths.push([input.index, "receive", addressIndex]);
  }
  return paths;
}

/** Assert the wallet's signed result is a decodable transaction hex. */
export function assertSigned(signedHex: string): string {
  if (typeof signedHex !== "string" || !/^[0-9a-f]+$/i.test(signedHex) || signedHex.length < 20) {
    throw new Error("The wallet did not return a signed transaction.");
  }
  return signedHex;
}
