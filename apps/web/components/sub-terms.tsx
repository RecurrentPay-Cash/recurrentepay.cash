import Card from "./ui/card";
import Amount from "./ui/amount";
import { UnitKey } from "@/lib/units";

export default function SubTerms({
  amountMinor,
  unit,
  periodLabel,
  mode,
  denomination,
  settlement,
  supporterPkh,
  supporteePkh,
  servicePkh,
  category,
}: {
  amountMinor: bigint | number | string;
  unit: UnitKey;
  periodLabel: string;
  mode: "A" | "B";
  denomination: string;
  settlement: string;
  supporterPkh: string;
  supporteePkh: string;
  servicePkh: string;
  category: string;
}) {
  return (
    <Card className="p-5">
      <h2 className="text-title text-ink">Terms</h2>
      <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-body-sm">
        <dt className="text-ink-muted">Amount</dt>
        <dd className="text-right text-ink">
          <Amount minor={amountMinor} unit={unit} /> / {periodLabel}
        </dd>
        <dt className="text-ink-muted">Mode</dt>
        <dd className="text-right text-ink">
          {mode === "A" ? "A · pay-then-use" : "B · lock-then-use"}
        </dd>
        <dt className="text-ink-muted">Denomination</dt>
        <dd className="text-right text-ink">{denomination}</dd>
        <dt className="text-ink-muted">Settlement</dt>
        <dd className="text-right text-ink">{settlement}</dd>
        <dt className="text-ink-muted">Supporter</dt>
        <dd className="truncate text-right font-mono text-ink-muted">
          {supporterPkh}
        </dd>
        <dt className="text-ink-muted">Supportee</dt>
        <dd className="truncate text-right font-mono text-ink-muted">
          {supporteePkh}
        </dd>
        <dt className="text-ink-muted">Service</dt>
        <dd className="truncate text-right font-mono text-ink-muted">
          {servicePkh}
        </dd>
        <dt className="text-ink-muted">Subscription</dt>
        <dd className="truncate text-right font-mono text-ink-muted">
          {category}
        </dd>
      </dl>
    </Card>
  );
}