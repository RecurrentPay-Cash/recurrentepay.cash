"use client";

import { Clock, Info, RotateCcw } from "lucide-react";
import { UnitKey } from "@/lib/units";
import { cn } from "@/lib/cn";
import Button from "./ui/button";
import Amount from "./ui/amount";

export type CancelRole = "supporter" | "supportee";
export type Money = { minor: bigint | number | string; unit: UnitKey };
export type Refund = Money & { equivalent?: Money };

/**
 * The cancel card. Explains the boundary-scheduled cancel, the consequences for
 * the viewer's role, the refund amount, and the platform service-key kill switch
 * (prominent, not a footnote). The app only *requests* the cancel — the txserver
 * builds/broadcasts it at the boundary.
 */
export default function CancelCard({
  role,
  title,
  amountMinor,
  unit,
  periodDays,
  boundaryLabel,
  boundaryInLabel,
  refund,
  pending,
  onSchedule,
  onNotNow,
  onRevoke,
  className,
}: {
  role: CancelRole;
  title: string;
  amountMinor: bigint | number | string;
  unit: UnitKey;
  periodDays: number;
  boundaryLabel: string;
  boundaryInLabel?: string;
  refund?: Refund;
  pending?: { boundaryLabel: string };
  onSchedule?: () => void;
  onNotNow?: () => void;
  onRevoke?: () => void;
  className?: string;
}) {
  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-baseline justify-between gap-3 text-body-sm">
        <span className="text-ink-muted">{title}</span>
        <span className="flex items-baseline gap-1">
          <Amount minor={amountMinor} unit={unit} className="text-ink" />
          <span className="text-ink-muted">/ {periodDays} days</span>
        </span>
      </div>

      <div className="rounded-lg border border-border bg-paper-muted p-4">
        <p className="flex items-center gap-2 text-body-sm font-medium text-ink">
          <Clock className="h-4 w-4 text-ink-muted" />
          Cancel does not take effect immediately.
        </p>
        <p className="mt-1 text-body-sm text-ink-muted">
          It is scheduled for the end of the current period
          {boundaryInLabel ? ` — ${boundaryInLabel}` : ""} ({boundaryLabel}).
        </p>
      </div>

      <div>
        <h3 className="text-label uppercase text-ink-subtle">
          What happens to you
        </h3>
        <ul className="mt-2 space-y-2 text-body-sm text-ink">
          {role === "supporter" ? (
            <>
              <li>
                Everything remaining — the escrow balance, plus any funds or
                tokens sent to the subscription — is returned to{" "}
                <strong>your address</strong>.
              </li>
              <li>Your future funding obligation ends.</li>
              <li>
                The supportee is paid what is already owed up to the cancel
                boundary.
              </li>
            </>
          ) : (
            <>
              <li>
                The subscription relationship terminates and{" "}
                <strong>no further periods accrue</strong>.
              </li>
              <li>
                The remaining balance is refunded to the <strong>supporter</strong>.
              </li>
              <li>You do not receive anything directly from this cancel.</li>
            </>
          )}
        </ul>
      </div>

      {refund && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-paper px-4 py-3 text-body-sm">
          <span className="text-ink-muted">
            {role === "supporter" ? "Refund to you" : "Refund to supporter"}
          </span>
          {refund.equivalent ? (
            <span className="flex flex-col items-end">
              <span className="text-ink">
                <span className="text-ink-muted">≈ </span>
                <Amount
                  minor={refund.equivalent.minor}
                  unit={refund.equivalent.unit}
                  className="text-ink"
                />
              </span>
              <span className="text-body-sm text-ink-subtle">
                paid as{" "}
                <Amount minor={refund.minor} unit={refund.unit} />
              </span>
            </span>
          ) : (
            <Amount minor={refund.minor} unit={refund.unit} className="text-ink" />
          )}
        </div>
      )}

      <div
        className="rounded-lg border border-warning/40 p-4"
        style={{ backgroundColor: "var(--color-warning-bg)" }}
        role="note"
      >
        <p className="flex gap-2 text-body-sm text-ink">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
          <span>
            <strong>Service-key disclosure.</strong> The platform holds the
            service key and <strong>can unilaterally cancel</strong> this
            subscription on the parties&apos; behalf, in addition to a cancel you
            request.
          </span>
        </p>
      </div>

      {pending ? (
        <div className="space-y-3">
          <div className="rounded-lg border border-border bg-paper p-4 text-body-sm text-ink">
            <strong>Scheduled.</strong> This subscription cancels at{" "}
            {pending.boundaryLabel}
            {boundaryInLabel ? ` (${boundaryInLabel})` : ""}.
          </div>
          <div className="flex justify-end gap-2">
            {onRevoke && (
              <Button variant="secondary" onClick={onRevoke}>
                <RotateCcw className="h-4 w-4" />
                Revoke scheduled cancel
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex justify-end gap-2">
          {onNotNow && (
            <Button variant="secondary" onClick={onNotNow}>
              Not now
            </Button>
          )}
          {onSchedule && <Button onClick={onSchedule}>Schedule cancel</Button>}
        </div>
      )}
    </div>
  );
}