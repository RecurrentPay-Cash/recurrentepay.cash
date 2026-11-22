"use client";

/** Runs a prepare → wallet-sign → broadcast cycle for a covenant action. */
import { useCallback, useState } from "react";
import { assertPrepared, inputPathsFor } from "@/lib/actions";
import { useWallet } from "@/components/wallet-provider";
import type { PreparedTransaction } from "@/lib/txserver";

export interface PreparedActionRunner {
  busy: boolean;
  error: string | null;
  run: (
    prepare: () => Promise<PreparedTransaction>,
    broadcast: (signedHex: string) => Promise<unknown>,
  ) => Promise<unknown | null>;
  clearError: () => void;
}

export function usePreparedAction(onDone?: () => void | Promise<void>): PreparedActionRunner {
  const wallet = useWallet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (
      prepare: () => Promise<PreparedTransaction>,
      broadcast: (signedHex: string) => Promise<unknown>,
    ): Promise<unknown | null> => {
      setBusy(true);
      setError(null);
      try {
        let session = wallet.session;
        if (session === null) {
          session = await wallet.authenticate();
        }
        if (session === null) {
          throw new Error(wallet.authError ?? "Sign in with your wallet first.");
        }
        const prepared = await prepare();
        assertPrepared(prepared);
        const signed = await wallet.signTransaction({
          unsignedHex: prepared.unsignedHex,
          sourceOutputs: prepared.sourceOutputs,
          inputPaths: inputPathsFor(prepared, wallet.addresses),
        });
        const result = await broadcast(signed);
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