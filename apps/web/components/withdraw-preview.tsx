"use client";

import { Info } from "lucide-react";
import Button from "./ui/button";
import Amount from "./ui/amount";
import { cn } from "@/lib/cn";
import { UnitKey } from "@/lib/units";
import type { MoneyValue } from "./reactivate-preview";

/**
 * Withdraw preview (supporter). Reclaims the balance funded above what the supportee
 * is still owed; elapsed periods stay with the supportee. Does NOT cancel.
 */
export default function WithdrawPreview({
  title,
  amountMinor,
  unit,
  periodLabel,
  elapsedPeriods,
  reclaimable,
  signing = false,
  onWithdraw,
  onNotNow,
  className,
}: {
  title: string;
  amountMinor: bigint | number | string;
  unit: UnitKey;
  periodLabel: string;
  elapsedPeriods: number;
  reclaimable: MoneyValue;
  signing?: boolean;
  onWithdraw?: () => void;
  onNotNow?: () => void;
  className?: string;
}) {
  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-baseline justify-between gap-3 text-body-sm">
        <span className="text-ink-muted">{title}</span>
        <span className="flex items-baseline gap-1">
          <Amount minor={amountMinor} unit={unit} className="text-ink" />
          <span className="text-ink-muted">/ {periodLabel}</span>
        </span>
      </div>

      <div className="flex gap-2 rounded-lg border border-border bg-paper-muted p-4 text-body-sm text-ink">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
        <span>
          Withdraw returns the balance you funded <strong>above what the supportee
          is still owed</strong>. Periods that have already elapsed stay with the
          supportee. Withdrawing does not cancel the subscription.
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-body-sm">
        <dt className="text-ink-muted">Reclaimable now</dt>
        <dd className="flex flex-col items-end text-ink">
          {reclaimable.equivalent ? (
            <>
              <span>
                <span className="text-ink-muted">≈ </span>
                <Amount
                  minor={reclaimable.equivalent.minor}
                  unit={reclaimable.equivalent.unit}
                  className="text-ink"
                />
              </span>
              <span className="text-body-sm text-ink-subtle">
                paid as <Amount minor={reclaimable.minor} unit={reclaimable.unit} />
              </span>
            </>
          ) : (
            <Amount
              minor={reclaimable.minor}
              unit={reclaimable.unit}
              className="text-ink"
            />
          )}
        </dd>

        <dt className="text-ink-muted">Periods retained for supportee</dt>
        <dd className="text-right text-ink">
          {elapsedPeriods} period{elapsedPeriods === 1 ? "" : "s"}
        </dd>

        <dt className="text-ink-muted">After withdraw</dt>
        <dd className="text-right text-ink-muted">
          Funded through today&apos;s owed periods — fund more or it may pause at
          the next boundary.
        </dd>
      </dl>

      <div className="flex justify-end gap-2">
        {onNotNow && (
          <Button variant="secondary" onClick={onNotNow} disabled={signing}>
            Not now
          </Button>
        )}
        <Button onClick={onWithdraw} loading={signing} disabled={signing}>
          {signing ? "Awaiting wallet signature…" : "Withdraw"}
        </Button>
      </div>
    </div>
  );
}