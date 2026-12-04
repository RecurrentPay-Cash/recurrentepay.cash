import { ReactNode } from "react";
import Link from "next/link";
import { UnitKey } from "@/lib/units";
import type { MoneyValue } from "@/lib/money";
import { cn } from "@/lib/cn";
import Card from "./ui/card";
import StatusChip, { SubscriptionStatus } from "./ui/status-chip";
import Amount from "./ui/amount";

export type Role = "supporter" | "supportee";

/**
 * A subscription, rendered from the viewer's role. Presentational only — actions
 * are passed in so the dashboard decides what each role may do in each state.
 */
export default function SubscriptionCard({
  role,
  title,
  subtitle,
  amountMinor,
  unit,
  periodDays,
  status,
  nextPaymentLabel,
  pausedPeriods,
  settlementNote,
  balance,
  coveredPeriods,
  detailsHref,
  actions,
  className,
}: {
  role: Role;
  title: string;
  subtitle?: string;
  amountMinor: bigint | number | string;
  unit: UnitKey;
  periodDays: number;
  status: SubscriptionStatus;
  nextPaymentLabel?: string;
  pausedPeriods?: number;
  settlementNote?: string;
  balance?: MoneyValue;
  coveredPeriods?: number;
  detailsHref?: string;
  actions?: ReactNode;
  className?: string;
}) {
  const periods = pausedPeriods ?? 1;
  let meta = "";
  if (status === "active") {
    meta = nextPaymentLabel ?? "";
  } else if (status === "paused") {
    meta =
      role === "supportee"
        ? `Paused for ${periods} period${periods === 1 ? "" : "s"} — awaiting reactivation`
        : `Paused${
            pausedPeriods
              ? ` — ${periods} period${periods === 1 ? "" : "s"} in arrears`
              : ""
          }. Reactivate to resume.`;
  } else {
    meta = "Canceled — remaining balance refunded to the supporter";
  }

  return (
    <Card className={cn("flex flex-col gap-4 p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-label uppercase text-ink-subtle">
            {role === "supportee" ? "Supportee" : "Supporter"}
          </p>
          <h3 className="mt-1 text-title text-ink">
            {detailsHref ? (
              <Link href={detailsHref} className="hover:underline">
                {title}
              </Link>
            ) : (
              title
            )}
          </h3>
          {subtitle && (
            <p className="mt-0.5 text-body-sm text-ink-muted">{subtitle}</p>
          )}
        </div>
        <StatusChip status={status} />
      </div>

      <div className="flex items-baseline gap-1.5">
        <Amount
          minor={amountMinor}
          unit={unit}
          className="text-headline text-ink"
        />
        <span className="text-body-sm text-ink-muted">/ {periodDays} days</span>
      </div>

      {settlementNote && (
        <p className="text-body-sm text-ink-subtle">{settlementNote}</p>
      )}

      {balance && (
        <div className="flex items-start justify-between gap-2 text-body-sm">
          <span className="text-ink-muted">Balance</span>
          <span className="flex flex-col items-end text-right text-ink">
            {balance.equivalent ? (
              <span>
                <span className="text-ink-muted">≈ </span>
                <Amount
                  minor={balance.equivalent.minor}
                  unit={balance.equivalent.unit}
                  className="text-ink"
                />
                <span className="text-ink-subtle"> · paid as </span>
                <Amount minor={balance.minor} unit={balance.unit} />
              </span>
            ) : (
              <Amount minor={balance.minor} unit={balance.unit} className="text-ink" />
            )}
            {coveredPeriods != null && status === "active" && (
              <span className="text-body-sm text-ink-subtle">
                covers {coveredPeriods} period{coveredPeriods === 1 ? "" : "s"}
              </span>
            )}
          </span>
        </div>
      )}

      {meta && <p className="text-body-sm text-ink-muted">{meta}</p>}

      {actions && <div className="mt-auto flex flex-wrap gap-2">{actions}</div>}
    </Card>
  );
}