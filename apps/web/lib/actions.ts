/**
 * Wallet-signed action plumbing.
 *
 * Every state-mutating covenant action follows the same shape:
 *
 *   prepare (txserver builds the unsigned tx with P2PKH placeholders)
 *     → wallet signs it (WizardConnect `signTransaction`)
 *     → broadcast (txserver relays the signed tx)
 *
 * The helpers here select the caller's UTXOs for the prepare call and turn the
 * server's `signableInputs` into WizardConnect `inputPaths`. Pure and unit-tested.
 */
import type {
  PreparedTransaction,
  SignableInput,
  WalletUtxo,
} from "@/lib/txserver";
import type { DerivedAddress } from "@/components/wallet-provider";
import { pkhFromAddress } from "@/lib/wallet/derive";

/** A wallet UTXO paired with the HD receive index it belongs to. */
export interface WalletInput {
  utxo: WalletUtxo;
  addressIndex: number;
}

/** Pair UTXOs with the derived address indices the app knows. */
export function walletInputs(
  utxos: WalletUtxo[],
  addresses: DerivedAddress[],
): WalletInput[] {
  const indexByAddress = new Map(addresses.map((a) => [a.address, a.index]));
  return utxos.flatMap((utxo) => {
    const addressIndex = indexByAddress.get(utxo.address);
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

/**
 * Assert the prepare response is usable by WizardConnect. The current txserver
 * returns `unsignedHex`/`signableInputs` but not `sourceOutputs`; the wallet
 * cannot sign without them (handoff §5).
 */
export function assertPrepared(
  prepared: PreparedTransaction,
): asserts prepared is PreparedTransaction {
  if (typeof prepared.unsignedHex !== "string" || prepared.unsignedHex === "") {
    throw new Error("The txserver returned no unsigned transaction to sign.");
  }
  if (
    !Array.isArray(prepared.sourceOutputs) ||
    prepared.sourceOutputs.length === 0
  ) {
    throw new Error(
      "This txserver build does not return sourceOutputs for wallet signing (handoff §5).",
    );
  }
  if (!Array.isArray(prepared.signableInputs)) {
    throw new Error(
      "This txserver build does not return signableInputs (handoff §5).",
    );
  }
}

/**
 * Build WizardConnect `inputPaths` from the server's signable inputs.
 *
 * The txserver returns each signable input's `address` (it does not know the
 * wallet's HD index). The web maps that address's pkh back to the derived
 * receive index. Addresses are compared by pkh, so a network-prefix mismatch
 * (`bchtest:` from the server vs `bitcoincash:` in production) does not matter.
 */
export function inputPathsFor(
  prepared: PreparedTransaction,
  addresses: DerivedAddress[] = [],
): Array<[number, "receive", number]> {
  return prepared.signableInputs.map((input: SignableInput) => {
    const pkh = input.address ? pkhFromAddress(input.address) : null;
    const match =
      pkh === null ? undefined : addresses.find((address) => address.pkh === pkh);
    return [
      input.inputIndex,
      "receive",
      match?.index ?? input.addressIndex ?? 0,
    ];
  });
}