"use client";

/**
 * WizardConnect pairing UI.
 *
 * The relay session is owned by the shared `WalletProvider`; this component only
 * drives the pairing UI (QR, copy link, status, retry). It is rendered inside a
 * dialog by `WizardConnectButton`, `SubscribeWizard`, etc.
 */
import { useEffect, useRef, useState } from "react";
import { AlphanumericQRCode } from "@wizardconnect/react";
import { Check, Copy, RefreshCw } from "lucide-react";
import Button from "./ui/button";
import { useWallet } from "./wallet-provider";

export default function WizardConnect({
  onConnected,
}: {
  /** Called once the wallet handshake completes (and on mount if connected). */
  onConnected?: () => void;
}) {
  const wallet = useWallet();
  const [copied, setCopied] = useState(false);
  const requested = useRef(false);
  const notified = useRef(false);

  // Start a pairing as soon as the UI is shown (idempotent in the hook).
  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    if (!wallet.connected && wallet.state === "idle") {
      wallet.connect();
    }
  }, [wallet]);

  useEffect(() => {
    if (wallet.connected && !notified.current) {
      notified.current = true;
      onConnected?.();
    }
  }, [wallet.connected, onConnected]);

  async function copy() {
    if (wallet.uri === null) return;
    try {
      await navigator.clipboard.writeText(wallet.uri);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable — the field is still selectable.
    }
  }

  const short =
    wallet.uri !== null && wallet.uri.length > 44
      ? `${wallet.uri.slice(0, 32)}…${wallet.uri.slice(-8)}`
      : wallet.uri;

  if (wallet.connected) {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="text-body-sm text-green-800 dark:text-green-300">
          Connected{wallet.walletName ? `: ${wallet.walletName}` : ""}
        </p>
        {wallet.address && (
          <code className="max-w-full truncate rounded-md border border-border bg-paper px-2 py-1.5 font-mono text-body-sm text-ink">
            {wallet.address}
          </code>
        )}
        {wallet.authenticating && (
          <p className="text-body-sm text-ink-muted">Signing in…</p>
        )}
        {wallet.authError && (
          <p className="text-body-sm text-[#8a5a00] dark:text-[#f5c66b]">
            {wallet.authError}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      {wallet.qrUri !== null ? (
        <div className="rounded-xl border border-border bg-white p-3">
          <AlphanumericQRCode
            value={wallet.qrUri}
            size={220}
            foreground="#0B0F0E"
            background="#FFFFFF"
          />
        </div>
      ) : (
        <div className="flex h-48 w-48 items-center justify-center rounded-xl border border-border bg-paper-muted text-body-sm text-ink-subtle">
          {wallet.error ?? "Preparing a pairing…"}
        </div>
      )}

      <p className="text-body-sm text-ink-muted">
        Scan with a WizardConnect wallet — or copy the link.
      </p>

      <div className="flex w-full items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md border border-border bg-paper px-2 py-1.5 text-left font-mono text-body-sm text-ink">
          {short ?? "—"}
        </code>
        <Button
          size="sm"
          variant="secondary"
          onClick={copy}
          disabled={wallet.uri === null}
          className="whitespace-nowrap"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copied" : "Copy link"}
        </Button>
      </div>

      {wallet.error && (
        <div className="flex items-center gap-2 text-body-sm text-danger">
          <span>{wallet.error}</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              void wallet.disconnect().then(() => wallet.connect());
            }}
          >
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </div>
      )}

      {wallet.state === "connecting" && (
        <p className="text-body-sm text-ink-subtle">Waiting for the wallet…</p>
      )}
    </div>
  );
}
