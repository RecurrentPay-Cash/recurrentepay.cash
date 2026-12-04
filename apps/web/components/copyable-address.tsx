"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { useToast } from "./ui/toast";

export default function CopyableAddress({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast("EMBER2026 address copied");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable — the address is still selectable.
    }
  }

  const short =
    value.length > 24 ? `${value.slice(0, 14)}…${value.slice(-6)}` : value;

  return (
    <span className="inline-flex items-center gap-1">
      <code className="font-mono text-[12px] text-white/80" title={value}>
        {short}
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label="Copy EMBER2026 address"
        className="rounded p-0.5 text-cyan-300 hover:bg-white/10"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>
    </span>
  );
}