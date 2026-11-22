"use client";

import { useState } from "react";

const NETWORKS = [
  { id: "mainnet", label: "Mainnet" },
  { id: "chipnet", label: "Chipnet" },
  { id: "testnet", label: "Testnet" },
] as const;

export type Network = (typeof NETWORKS)[number]["id"];

/** Demo-only network switcher. The production app never shows this. */
export default function NetworkSelect() {
  const [network, setNetwork] = useState<Network>("mainnet");

  return (
    <label className="inline-flex items-center gap-2 text-body-sm text-ink-muted">
      <span className="hidden sm:inline">Network</span>
      <select
        value={network}
        onChange={(event) => setNetwork(event.target.value as Network)}
        className="h-9 rounded-md border border-border bg-paper px-2 text-body-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        {NETWORKS.map((n) => (
          <option key={n.id} value={n.id}>
            {n.label}
          </option>
        ))}
      </select>
    </label>
  );
}