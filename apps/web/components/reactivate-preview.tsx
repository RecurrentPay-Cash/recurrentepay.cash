"use client";

import { AlertTriangle, Clock, Minus, Plus } from "lucide-react";
import Button from "./ui/button";
import Amount from "./ui/amount";
import { cn } from "@/lib/cn";
import { UnitKey } from "@/lib/units";
import type { MoneyValue } from "@/lib/money";

export type { MoneyValue } from "@/lib/money";

const MAX_FUND = 12;
const toBig = (value: bigint | number | string): bigint =>
  typeof value === "bigint" ? value : BigInt(String(value ?? "0"));

/**
 * Reactivate preview (supporter, paused subs only). Reactivate is the ONLY path that
 * forgives arrears: it pays the supportee the remaining balance and starts fresh,
 * fully-funded periods at the (promoted) terms. Funding extra periods is allowed.
 */
export default function ReactivatePreview({
  title,
  amountMinor,
  unit,
  periodLabel,
  pausedPeriods,
  payout,
  freshPeriodMinor,
  settleUnit,
  settlementPerPeriodMinor,
  periodsToFund = 1,
  onPeriodsChange,
  fee,
  feeNote,
  signing = false,
  onReactivate,
  onNotNow,
  className,
}: {
  title: string;
  amountMinor: bigint | number | string;
  unit: UnitKey;
  periodLabel: string;
  pausedPeriods: number;
  payout: MoneyValue;
  freshPeriodMinor?: bigint | number | string;
  settleUnit?: UnitKey;
  settlementPerPeriodMinor?: bigint | number | string;
  periodsToFund?: number;
  onPeriodsChange?: (periods: number) => void;
  fee?: MoneyValue;
  feeNote?: string;
  signing?: boolean;
  onReactivate?: () => void;
  onNotNow?: () => void;
  className?: string;
}) {
  const settle = settleUnit ?? unit;
  const fundingDisplay =
    toBig(freshPeriodMinor ?? amountMinor) * BigInt(periodsToFund);
  const fundingSettle =
    toBig(settlementPerPeriodMinor ?? freshPeriodMinor ?? amountMinor) *
    BigInt(periodsToFund);

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-baseline justify-between gap-3 text-body-sm">
        <span className="text-ink-muted">{title}</span>
        <span className="flex items-baseline gap-1">
          <Amount minor={amountMinor} unit={unit} className="text-ink" />
          <span className="text-ink-muted">/ {periodLabel}</span>
        </span>
      </div>

      <div
        className="flex gap-2 rounded-lg border border-warning/40 p-4 text-body-sm text-ink"
        style={{ backgroundColor: "var(--color-warning-bg)" }}
        role="note"
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
        <span>
          This subscription is paused with{" "}
          <strong>
            {pausedPeriods} period{pausedPeriods === 1 ? "" : "s"} in arrears
          </strong>
          . Reactivating <strong>waives them</strong>. You pay for the current
          period; that payment plus the subscription&apos;s remaining balance go
          to the supportee.
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-paper-muted p-3">
        <span className="text-body-sm text-ink-muted">
          Fresh periods to fund
        </span>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            aria-label="Remove a period"
            disabled={periodsToFund <= 1 || signing}
            onClick={() => onPeriodsChange?.(Math.max(1, periodsToFund - 1))}
          >
            <Minus className="h-4 w-4" />
          </Button>
          <span className="w-8 text-center text-title tabular-nums text-ink">
            {periodsToFund}
          </span>
          <Button
            size="sm"
            variant="secondary"
            aria-label="Add a period"
            disabled={periodsToFund >= MAX_FUND || signing}
            onClick={() =>
              onPeriodsChange?.(Math.min(MAX_FUND, periodsToFund + 1))
            }
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-body-sm">
        <dt className="text-ink-muted">Periods waived</dt>
        <dd className="text-right text-ink">
          {pausedPeriods} period{pausedPeriods === 1 ? "" : "s"}
        </dd>

        <dt className="text-ink-muted">Supportee payout</dt>
        <dd className="flex flex-col items-end text-ink">
          {payout.equivalent ? (
            <>
              <span>
                <span className="text-ink-muted">≈ </span>
                <Amount
                  minor={payout.equivalent.minor}
                  unit={payout.equivalent.unit}
                  className="text-ink"
                />
              </span>
              <span className="text-body-sm text-ink-subtle">
                paid as <Amount minor={payout.minor} unit={payout.unit} />
              </span>
            </>
          ) : (
            <Amount minor={payout.minor} unit={payout.unit} className="text-ink" />
          )}
        </dd>

        <dt className="text-ink-muted">Fresh funding</dt>
        <dd className="flex flex-col items-end text-ink">
          <Amount minor={fundingDisplay} unit={unit} />
          {settle !== unit && (
            <span className="text-body-sm text-ink-subtle">
              paid as <Amount minor={fundingSettle} unit={settle} />
            </span>
          )}
        </dd>

        <dt className="text-ink-muted">Service fee</dt>
        <dd className="text-right text-ink">
          {fee ? (
            <>
              1% · ≈ <Amount minor={fee.minor} unit={fee.unit} /> per payment
            </>
          ) : (
            feeNote ?? "1% per payment (min 1 unit)"
          )}
        </dd>
      </dl>

      <p className="flex gap-2 text-body-sm text-ink-subtle">
        <Clock className="mt-0.5 h-4 w-4 shrink-0" />
        The supportee is paid the remaining balance and the clock realigns on the
        grid. Fund at least one fresh period to resume.
      </p>

      <div className="flex justify-end gap-2">
        {onNotNow && (
          <Button variant="secondary" onClick={onNotNow} disabled={signing}>
            Not now
          </Button>
        )}
        <Button onClick={onReactivate} loading={signing} disabled={signing}>
          {signing ? "Awaiting wallet signature…" : "Reactivate"}
        </Button>
      </div>
    </div>
  );
}