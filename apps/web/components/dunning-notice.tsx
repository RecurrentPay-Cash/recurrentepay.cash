import { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import Amount from "./ui/amount";
import { cn } from "@/lib/cn";
import type { MoneyValue } from "@/lib/money";

export default function DunningNotice({
  role,
  title,
  periods,
  shortfall,
  autoCancelAfter,
  retrying = true,
  actions,
  className,
}: {
  role: "supporter" | "supportee";
  title: string;
  periods: number;
  shortfall?: MoneyValue;
  autoCancelAfter?: number;
  retrying?: boolean;
  actions?: ReactNode;
  className?: string;
}) {
  const p = `${periods} period${periods === 1 ? "" : "s"}`;

  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 rounded-xl border border-warning/40 p-4",
        className,
      )}
      style={{ backgroundColor: "var(--color-warning-bg)" }}
      role="status"
    >
      <div className="flex gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" />
        <div className="text-body-sm text-ink">
          <p className="font-medium">
            {role === "supporter"
              ? `Payment failed — ${title} is paused`
              : `Subscription paused — ${title}`}
          </p>
          <p className="mt-0.5 text-ink-muted">
            {role === "supporter" ? (
              <>
                {p} in arrears.
                {shortfall && (
                  <>
                    {" "}
                    Short by{" "}
                    <Amount minor={shortfall.minor} unit={shortfall.unit} />
                    {shortfall.equivalent && (
                      <>
                        {" "}
                        (≈{" "}
                        <Amount
                          minor={shortfall.equivalent.minor}
                          unit={shortfall.equivalent.unit}
                        />
                        )
                      </>
                    )}
                    .
                  </>
                )}
                {retrying && " The next pull retries automatically."}
              </>
            ) : (
              <>
                The supporter is {p} in arrears, awaiting reactivation.
                {autoCancelAfter
                  ? ` Auto-cancel applies after ${autoCancelAfter} inactive periods.`
                  : ""}
              </>
            )}
          </p>
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}