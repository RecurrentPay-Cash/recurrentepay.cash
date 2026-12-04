"use client";

import { Info, Minus, Plus, Ban } from "lucide-react";
import Button from "./ui/button";
import Amount from "./ui/amount";
import { cn } from "@/lib/cn";
import { UnitKey } from "@/lib/units";
import type { MoneyValue } from "@/lib/money";

const MAX_PERIODS = 12;

/**
 * Fund / top-up preview. Active subs only. Adds whole periods, itemizes external
 * value (strays absorbed, foreign tokens returned), and blocks the wrong asset.
 */
export default function FundPreview({
  title,
  amountMinor,
  unit,
  periodLabel,
  settleUnit,
  periodsToAdd,
  onPeriodsChange,
  currentCoverage,
  costSettlement,
  currentBalance,
  straysAbsorbed,
  foreignTokensReturned,
  wrongAsset = false,
  signing = false,
  onFund,
  onNotNow,
  className,
}: {
  title: string;
  amountMinor: bigint | number | string;
  unit: UnitKey;
  periodLabel: string;
  settleUnit: UnitKey;
  periodsToAdd: number;
  onPeriodsChange: (periods: number) => void;
  currentCoverage: number;
  costSettlement: MoneyValue;
  currentBalance?: MoneyValue;
  straysAbsorbed?: MoneyValue;
  foreignTokensReturned?: number;
  wrongAsset?: boolean;
  signing?: boolean;
  onFund?: () => void;
  onNotNow?: () => void;
  className?: string;
}) {
  const perPeriod =
    typeof amountMinor === "bigint" ? amountMinor : BigInt(amountMinor || "0");
  const costMinor = perPeriod * BigInt(periodsToAdd);
  const toBig = (value: bigint | number | string): bigint =>
    typeof value === "bigint" ? value : BigInt(String(value ?? "0"));
  const coverageAfter = currentCoverage + periodsToAdd;
  const afterMinor =
    (currentBalance ? toBig(currentBalance.minor) : 0n) +
    toBig(costSettlement.minor);
  const equivAfter =
    settleUnit !== unit
      ? { minor: (perPeriod * BigInt(coverageAfter)).toString(), unit }
      : undefined;

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-baseline justify-between gap-3 text-body-sm">
        <span className="text-ink-muted">{title}</span>
        <span className="flex items-baseline gap-1">
          <Amount minor={amountMinor} unit={unit} className="text-ink" />
          <span className="text-ink-muted">/ {periodLabel}</span>
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-paper-muted p-4">
        <span className="text-body-sm text-ink-muted">Periods to add</span>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            aria-label="Remove a period"
            disabled={periodsToAdd <= 1 || signing}
            onClick={() => onPeriodsChange(Math.max(1, periodsToAdd - 1))}
          >
            <Minus className="h-4 w-4" />
          </Button>
          <span className="w-8 text-center text-title tabular-nums text-ink">
            {periodsToAdd}
          </span>
          <Button
            size="sm"
            variant="secondary"
            aria-label="Add a period"
            disabled={periodsToAdd >= MAX_PERIODS || signing}
            onClick={() =>
              onPeriodsChange(Math.min(MAX_PERIODS, periodsToAdd + 1))
            }
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-body-sm">
        <dt className="text-ink-muted">Amount</dt>
        <dd className="text-right text-ink">
          <Amount minor={costMinor} unit={unit} />
        </dd>

        {settleUnit !== unit && (
          <>
            <dt className="text-ink-muted">Paid in {settleUnit}</dt>
            <dd className="text-right text-ink">
              <Amount minor={costSettlement.minor} unit={settleUnit} />
            </dd>
          </>
        )}

        <dt className="text-ink-muted">Coverage</dt>
        <dd className="text-right text-ink">
          {currentCoverage} → {coverageAfter} periods
        </dd>

        {currentBalance && (
          <>
            <dt className="text-ink-muted">Balance after</dt>
            <dd className="flex flex-col items-end text-right text-ink">
              {settleUnit !== unit && equivAfter ? (
                <span>
                  <span className="text-ink-muted">≈ </span>
                  <Amount
                    minor={equivAfter.minor}
                    unit={equivAfter.unit}
                    className="text-ink"
                  />
                  <span className="text-ink-subtle"> · </span>
                  <Amount
                    minor={afterMinor.toString()}
                    unit={settleUnit}
                  />
                </span>
              ) : (
                <Amount
                  minor={afterMinor.toString()}
                  unit={settleUnit}
                  className="text-ink"
                />
              )}
            </dd>
          </>
        )}
      </dl>

      {(straysAbsorbed || foreignTokensReturned != null) && (
        <div className="flex gap-2 rounded-lg border border-border bg-paper p-3 text-body-sm text-ink-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {straysAbsorbed && (
              <>
                This top-up will absorb an external send of{" "}
                <Amount minor={straysAbsorbed.minor} unit={straysAbsorbed.unit} />{" "}
                — it will count toward your balance.{" "}
              </>
            )}
            {foreignTokensReturned != null && foreignTokensReturned > 0 && (
              <>
                {foreignTokensReturned} token
                {foreignTokensReturned === 1 ? "" : "s"} of another category will
                be returned to your address.
              </>
            )}
          </span>
        </div>
      )}

      {wrongAsset && (
        <div
          className="flex gap-2 rounded-lg border border-danger/40 p-3 text-body-sm text-ink"
          style={{ backgroundColor: "var(--color-danger-bg)" }}
          role="alert"
        >
          <Ban className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
          <span>
            <strong>Wrong asset.</strong> This subscription is funded in{" "}
            {settleUnit}. Funding with a different asset is blocked before
            signing — wrong-asset sends are recovered automatically.
          </span>
        </div>
      )}

      <div className="flex justify-end gap-2">
        {onNotNow && (
          <Button variant="secondary" onClick={onNotNow} disabled={signing}>
            Not now
          </Button>
        )}
        <Button
          onClick={onFund}
          loading={signing}
          disabled={signing || wrongAsset}
        >
          {signing ? "Awaiting wallet signature…" : "Top up"}
        </Button>
      </div>
    </div>
  );
}