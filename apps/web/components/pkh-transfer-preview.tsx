"use client";

import { AlertTriangle } from "lucide-react";
import Button from "./ui/button";
import { Field, Input } from "./ui/field";

/**
 * setPkh transfer confirmation (supporter-only, unilateral, irreversible).
 * The new address controls refunds, cancel, and future payments immediately.
 */
export default function PkhTransferPreview({
  currentPkh,
  address,
  onAddressChange,
  confirmed,
  onConfirmChange,
  error,
  signing = false,
  canTransfer,
  onTransfer,
  onNotNow,
}: {
  currentPkh: string;
  address: string;
  onAddressChange: (value: string) => void;
  confirmed: boolean;
  onConfirmChange: (value: boolean) => void;
  error?: string;
  signing?: boolean;
  canTransfer: boolean;
  onTransfer?: () => void;
  onNotNow?: () => void;
}) {
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-body-sm">
        <dt className="text-ink-muted">Current address</dt>
        <dd className="truncate text-right font-mono text-ink-muted">
          {currentPkh}
        </dd>
        <dt className="text-ink-muted">New address</dt>
        <dd className="truncate text-right font-mono text-ink">
          {address || "—"}
        </dd>
      </dl>

      <Field label="New BCH address" required error={error}>
        {(props) => (
          <Input
            {...props}
            value={address}
            onChange={(event) => onAddressChange(event.target.value)}
            placeholder="bitcoincash:q…"
            className="font-mono"
          />
        )}
      </Field>

      <div
        className="flex gap-2 rounded-lg border border-danger/40 p-4 text-body-sm text-ink"
        style={{ backgroundColor: "var(--color-danger-bg)" }}
        role="alert"
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
        <span>
          <strong>This is irreversible.</strong> The new address will control
          refunds, cancel, and future payments. You lose these rights immediately.
        </span>
      </div>

      <label className="flex items-start gap-2 text-body-sm text-ink">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => onConfirmChange(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-500"
        />
        <span>
          I understand the new address will control refunds, cancel, and future
          payments.
        </span>
      </label>

      <div className="flex justify-end gap-2">
        {onNotNow && (
          <Button variant="secondary" onClick={onNotNow} disabled={signing}>
            Not now
          </Button>
        )}
        <Button
          onClick={onTransfer}
          loading={signing}
          disabled={!canTransfer || signing}
        >
          {signing ? "Awaiting wallet signature…" : "Transfer"}
        </Button>
      </div>
    </div>
  );
}