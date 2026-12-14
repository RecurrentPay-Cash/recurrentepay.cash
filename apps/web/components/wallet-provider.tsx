"use client";

/**
 * Wallet + session provider.
 *
 * Wraps the WizardConnect relay lifecycle (one shared session for the whole app)
 * and derives the party identity (`pkh`/address) from the wallet's xpub. It also
 * runs the signed-challenge authentication against the txserver:
 *
 *   challenge tx (spends one of the caller's UTXOs) → wallet signs it (never
 *   broadcast) → txserver verifies the signature and issues a bearer session.
 *
 * WizardConnect signs transactions only — there is no generic message signing —
 * which is why the proof is a transaction (see
 * `txserver-requirements-dapp-handoff.md` §2).
 *
 * Chain reads (the wallet's UTXOs) and broadcasts go straight to **our own**
 * Electrum server over WebSocket (`@/lib/electrum`), not through the txserver.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useWizardConnect, type UseWizardConnectResult } from "@wizardconnect/react";
import { webConfig } from "@/lib/config";
import { txserver, type Session, type WalletUtxo } from "@/lib/txserver";
import {
  addressFromPubkey,
  p2pkhLockingBytecode,
  pkhFromPubkey,
} from "@/lib/wallet/derive";
import { electrumChain } from "@/lib/electrum";

/** How many receive-path indices to derive (matches a typical gap limit). */
export const RECEIVE_LOOKAHEAD = 5;

/** A derived address, with the HD index it came from. */
export interface DerivedAddress {
  index: number;
  address: string;
  /** The address's P2PKH locking bytecode hex (`76a914<pkh>88ac`) — the Electrum query key. */
  lockingBytecode: string;
  pkh: string;
  pubkey: Uint8Array;
}

export interface WalletContextValue {
  state: UseWizardConnectResult["state"];
  walletName: string | null;
  uri: string | null;
  qrUri: string | null;
  error: string | null;
  connect: () => boolean;
  disconnect: () => Promise<void>;
  /** True once the wallet handshake completed. */
  connected: boolean;
  /** The primary (receive index 0) pkh — the party identity. */
  pkh: string | null;
  address: string | null;
  /** Derived receive addresses for the auth challenge / UTXO lookup. */
  addresses: DerivedAddress[];
  session: Session | null;
  authenticating: boolean;
  authError: string | null;
  /** Run the signed-challenge auth. Safe to call repeatedly. */
  authenticate: () => Promise<Session | null>;
  /**
   * Sign a transaction the app built and return the signed hex (the app
   * broadcasts it over Electrum WebSocket; the wallet does not broadcast).
   */
  signTransaction: (request: {
    unsignedHex: string;
    sourceOutputs: unknown[];
    inputPaths: Array<[number, string, number]>;
    broadcast?: boolean;
    userPrompt?: string;
  }) => Promise<string>;
  /**
   * Fetch the connected wallet's UTXOs, read directly over Electrum WebSocket
   * from **our own** server (no txserver round-trip). Returns every derived
   * receive address's UTXOs in the txserver's `WalletUtxo` shape.
   */
  walletUtxos: (query?: { pkh?: string; address?: string }) => Promise<WalletUtxo[]>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const wc = useWizardConnect({
    dappName: "RecurrentPay.Cash",
    dappIcon: `${typeof window === "undefined" ? "" : window.location.origin}/brand/recurrentpay-cash-iso.svg`,
  });
  const { manager } = wc;
  const connected = wc.state === "connected" && manager !== null;

  const addresses = useMemo<DerivedAddress[]>(() => {
    if (manager === null || !connected) return [];
    const out: DerivedAddress[] = [];
    for (let index = 0; index < RECEIVE_LOOKAHEAD; index += 1) {
      const pubkey = manager.getPubkey(0, BigInt(index));
      if (pubkey === undefined) continue;
      const address = addressFromPubkey(pubkey, webConfig.network);
      out.push({
        index,
        address,
        lockingBytecode: p2pkhLockingBytecode(pubkey),
        pkh: pkhFromPubkey(pubkey),
        pubkey,
      });
    }
    return out;
  }, [manager, connected]);

  const primary = addresses[0];

  const [session, setSession] = useState<Session | null>(null);
  const [authenticating, setAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const autoAuthFor = useRef<string | null>(null);

  const authenticate = useCallback(async (): Promise<Session | null> => {
    if (manager === null || primary === undefined) {
      setAuthError("Connect a wallet to sign in.");
      return null;
    }
    const existing = txserver.session;
    if (existing !== null && existing.pkh === primary.pkh && existing.expiresAt > Date.now() / 1000) {
      setSession(existing);
      return existing;
    }
    setAuthenticating(true);
    setAuthError(null);
    try {
      const challenge = await txserver.createChallenge({
        pkh: primary.pkh,
        addresses: addresses.map(({ address, index }) => ({ address, index })),
      });
      if (
        typeof challenge.unsignedHex !== "string" ||
        !Array.isArray(challenge.sourceOutputs)
      ) {
        throw new Error(
          "The txserver does not support signed-challenge authentication yet.",
        );
      }
      const response = await manager.signTransaction({
        transaction: {
          transaction: challenge.unsignedHex,
          sourceOutputs: challenge.sourceOutputs as never[],
          broadcast: false,
          userPrompt: "Sign in to RecurrentPay.Cash",
        },
        inputPaths: [[challenge.inputIndex, "receive", challenge.addressIndex]],
      });
      if (response.error !== undefined) {
        throw new Error(response.error || "The wallet rejected the signature.");
      }
      const created = await txserver.createSession({
        pkh: primary.pkh,
        challenge: challenge.challenge,
        signedTransaction: response.signedTransaction,
      });
      setSession(created);
      return created;
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : "Could not sign in.",
      );
      return null;
    } finally {
      setAuthenticating(false);
    }
  }, [manager, primary, addresses]);

  // Auto-attempt auth once per connected pkh. A failure is surfaced (not fatal):
  // reads degrade to the signed-out state until the txserver endpoint lands.
  useEffect(() => {
    if (!connected || primary === undefined) {
      autoAuthFor.current = null;
      return;
    }
    if (autoAuthFor.current === primary.pkh) return;
    autoAuthFor.current = primary.pkh;
    void authenticate();
  }, [connected, primary, authenticate]);

  const signTransaction = useCallback(
    async (request: {
      unsignedHex: string;
      sourceOutputs: unknown[];
      inputPaths: Array<[number, string, number]>;
      broadcast?: boolean;
      userPrompt?: string;
    }): Promise<string> => {
      if (manager === null) throw new Error("No wallet connected.");
      const response = await manager.signTransaction({
        transaction: {
          transaction: request.unsignedHex,
          sourceOutputs: request.sourceOutputs as never[],
          broadcast: request.broadcast ?? false,
          ...(request.userPrompt === undefined ? {} : { userPrompt: request.userPrompt }),
        },
        inputPaths: request.inputPaths,
      });
      if (response.error !== undefined) {
        throw new Error(response.error || "The wallet rejected the signature.");
      }
      return response.signedTransaction;
    },
    [manager],
  );

  const disconnect = useCallback(async () => {
    txserver.clearSession();
    setSession(null);
    setAuthError(null);
    autoAuthFor.current = null;
    await wc.disconnect();
  }, [wc]);

  /**
   * Read the wallet's UTXOs straight from our Electrum server over WebSocket
   * (add-app-side-tx § D2). Every derived receive address is queried; the
   * results are returned in the txserver's `WalletUtxo` shape so the existing
   * input-selection helpers work unchanged.
   */
  const walletUtxos = useCallback(
    async (query: { pkh?: string; address?: string } = {}): Promise<WalletUtxo[]> => {
      const targets =
        query.address !== undefined
          ? addresses.filter((address) => address.address === query.address)
          : addresses.filter(
              (address) => query.pkh === undefined || address.pkh === query.pkh,
            );
      const chain = electrumChain();
      const perAddress = await Promise.all(
        targets.map(async (derived) => ({
          derived,
          utxos: await chain.listUnspent(derived.lockingBytecode),
        })),
      );
      return perAddress.flatMap(({ derived, utxos }) =>
        utxos.map((utxo) => ({
          txid: utxo.txid,
          vout: utxo.vout,
          satoshis: utxo.satoshis.toString(),
          lockingBytecode: derived.lockingBytecode,
          address: derived.address,
          ...(utxo.category === undefined
            ? {}
            : {
                token: {
                  category: utxo.category,
                  amount: (utxo.amount ?? 0n).toString(),
                  ...(utxo.nft === undefined ? {} : { nft: utxo.nft }),
                },
              }),
        })),
      );
    },
    [addresses],
  );

  const value: WalletContextValue = {
    state: wc.state,
    walletName: wc.walletName,
    uri: wc.uri,
    qrUri: wc.qrUri,
    error: wc.error,
    connect: wc.connect,
    disconnect,
    connected,
    pkh: primary?.pkh ?? null,
    address: primary?.address ?? null,
    addresses,
    session,
    authenticating,
    authError,
    authenticate,
    signTransaction,
    walletUtxos,
  };

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

/** Access the shared wallet context. Throws outside a `WalletProvider`. */
export function useWallet(): WalletContextValue {
  const context = useContext(WalletContext);
  if (context === null) {
    throw new Error("useWallet must be used within a WalletProvider");
  }
  return context;
}
