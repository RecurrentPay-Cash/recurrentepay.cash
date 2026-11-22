"use client";

// WizardConnect integration notes: https://docs.riftenlabs.com/wizardconnect/dapp/

import { useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import Button from "./ui/button";
import WizardHat from "./ui/wizard-hat";

const CONNECTION_URI = "wizardconnect://session/9f2a-demo-4c41d";
const QR_SIZE = 25;

function QrMock() {
  const cells = useMemo(() => {
    const out: { x: number; y: number }[] = [];
    const fooders = [
      [0, 0],
      [QR_SIZE - 7, 0],
      [0, QR_SIZE - 7],
    ];
    const inFinder = (x: number, y: number) =>
      fooders.some(
        ([zx, zy]) => x >= zx && x < zx + 7 && y >= zy && y < zy + 7,
      );
    for (let y = 0; y < QR_SIZE; y += 1) {
      for (let x = 0; x < QR_SIZE; x += 1) {
        if (inFinder(x, y)) continue;
        if ((x * 5 + y * 3 + x * y * 2) % 11 < 6) out.push({ x, y });
      }
    }
    return out;
  }, []);

  return (
    <svg
      viewBox={`0 0 ${QR_SIZE} ${QR_SIZE}`}
      className="h-full w-full"
      aria-hidden="true"
    >
      <rect width={QR_SIZE} height={QR_SIZE} fill="#fff" />
      {cells.map((cell, index) => (
        <rect
          key={index}
          x={cell.x}
          y={cell.y}
          width={1}
          height={1}
          fill="#0B0F0E"
        />
      ))}
      {[
        [0, 0],
        [QR_SIZE - 7, 0],
        [0, QR_SIZE - 7],
      ].map(([x, y], index) => (
        <g key={index}>
          <rect x={x} y={y} width={7} height={7} fill="#0B0F0E" />
          <rect x={x + 1} y={y + 1} width={5} height={5} fill="#fff" />
          <rect x={x + 2} y={y + 2} width={3} height={3} fill="#0B0F0E" />
        </g>
      ))}
    </svg>
  );
}

export default function WizardConnect({
  uri = CONNECTION_URI,
  status = "waiting",
  address,
  onConnected,
}: {
  uri?: string;
  status?: "waiting" | "connected";
  address?: string;
  onConnected?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(uri);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable — the field is still selectable.
    }
  }

  const short =
    uri.length > 44 ? `${uri.slice(0, 32)}…${uri.slice(-8)}` : uri;

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <button
        type="button"
        onClick={copy}
        aria-label="Copy WizardConnect link"
        className="relative rounded-xl border border-border bg-white p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <div className="h-44 w-44">
          <QrMock />
        </div>
        <span className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-xl border border-border bg-white shadow-sm">
          <WizardHat className="h-7 w-7 text-cyan-700" />
        </span>
      </button>

      <p className="text-body-sm text-ink-muted">
        Scan with a WizardConnect wallet — or copy the link.
      </p>

      <div className="flex w-full items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md border border-border bg-paper px-2 py-1.5 text-left font-mono text-body-sm text-ink">
          {short}
        </code>
        <Button
          size="sm"
          variant="secondary"
          onClick={copy}
          className="whitespace-nowrap"
        >
          {copied ? (
            <Check className="h-4 w-4" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
          {copied ? "Copied" : "Copy link"}
        </Button>
      </div>

      {status === "connected" ? (
        <p className="text-body-sm text-green-800 dark:text-green-300">
          Connected{address ? `: ${address}` : ""}
        </p>
      ) : (
        <p className="text-body-sm text-ink-subtle">Waiting for the wallet…</p>
      )}

      {onConnected && status !== "connected" && (
        <Button variant="ghost" onClick={onConnected}>
          Simulate connect
        </Button>
      )}
    </div>
  );
}