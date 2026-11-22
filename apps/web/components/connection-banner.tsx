"use client";

import { useState } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import Button from "./ui/button";
import { cn } from "@/lib/cn";

export default function ConnectionBanner({
  reason = "txserver",
  onRetry,
}: {
  reason?: "txserver" | "offline";
  onRetry?: () => void;
}) {
  const [retrying, setRetrying] = useState(false);

  function retry() {
    setRetrying(true);
    onRetry?.();
    setTimeout(() => setRetrying(false), 1500);
  }

  const message =
    reason === "offline"
      ? "You're offline — check your connection. Some state may be stale."
      : "Can't reach the txserver — some state may be stale. Retrying automatically.";

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 p-3 text-body-sm text-ink"
      style={{ backgroundColor: "var(--color-warning-bg)" }}
      role="status"
    >
      <span className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-ink-muted" />
        {message}
      </span>
      <Button
        size="sm"
        variant="secondary"
        onClick={retry}
        disabled={retrying}
      >
        <RotateCw className={cn("h-4 w-4", retrying && "animate-spin")} />
        {retrying ? "Retrying…" : "Retry now"}
      </Button>
    </div>
  );
}