"use client";

/**
 * Runs a build → wallet-sign → Electrum-broadcast cycle for a covenant action
 * (add-app-side-tx task 3.2).
 *
 * No `prepare/*` round-trip: the action builds the unsigned tx itself with the
 * shared builder (`@/lib/actions-flow`), the wallet signs it (WizardConnect), and
 * the app broadcasts the signed tx over the Electrum WebSocket.
 */
import { useCallback, useState } from "react";
import { useWallet } from "@/components/wallet-provider";
import { electrumChain } from "@/lib/electrum";
import {
  runTokenAction,
  type ActionRequest,
  type ActionResult,
} from "@/lib/actions-flow";
import { p2pkhLockFromPkh } from "@/lib/wallet/derive";

export interface ActionRunner {
  busy: boolean;
  error: string | null;
  run: (
    request: ActionRequestInput & {
      /** Fetch the wallet's UTXOs from our Electrum server (defaults to the connected wallet). */
      walletUtxos?: () => Promise<ActionRequest["walletUtxos"]>;
      now?: number;
    },
  ) => Promise<ActionResult | null>;
  clearError: () => void;
}

/**
 * The caller may supply the other party's presence UTXO as a string `pkh`; the
 * hook derives its P2PKH lock. (The txserver's relay is the coordination point.)
 */
export type ActionRequestInput = Omit<ActionRequest, "walletUtxos" | "counterpartyInput"> & {
  counterpartyInput?: Omit<NonNullable<ActionRequest["counterpartyInput"]>, "lockingBytecode"> & {
    lockingBytecode?: string;
    /** The counterparty's pkh (hex); its P2PKH lock is derived. */
    pkh?: string;
  };
};

export function useAction(onDone?: () => void | Promise<void>): ActionRunner {
  const wallet = useWallet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback<ActionRunner["run"]>(
    async (request) => {
      setBusy(true);
      setError(null);
      try {
        if (!wallet.connected) {
          throw new Error("Connect a wallet first.");
        }
        const walletUtxos = request.walletUtxos ?? (() => wallet.walletUtxos());
        const { counterpartyInput: rawCounterparty, ...rest } = request;
        const resolved = resolveCounterparty(rawCounterparty);
        const result = await runTokenAction(
          {
            chain: electrumChain(),
            wallet: { addresses: wallet.addresses, sign: wallet.signTransaction },
            now: request.now ?? Math.floor(Date.now() / 1000),
          },
          {
            ...rest,
            ...(resolved === undefined ? {} : { counterpartyInput: resolved }),
            walletUtxos: await walletUtxos(),
          },
        );
        await onDone?.();
        return result;
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "The action failed.");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [wallet, onDone],
  );

  return {
    busy,
    error,
    run,
    clearError: () => setError(null),
  };
}

/** Resolve the counterparty presence input to the builder's `CounterpartyPresence`. */
function resolveCounterparty(
  input: ActionRequestInput["counterpartyInput"],
): ActionRequest["counterpartyInput"] {
  if (input === undefined) return undefined;
  const lockingBytecode =
    input.lockingBytecode ?? (input.pkh === undefined ? undefined : p2pkhLockFromPkh(input.pkh));
  if (lockingBytecode === undefined) {
    throw new Error("The other party's presence input needs a pkh (or a P2PKH lock).");
  }
  return {
    txid: input.txid,
    vout: input.vout,
    ...(input.satoshis === undefined ? {} : { satoshis: input.satoshis }),
    lockingBytecode,
  };
}
