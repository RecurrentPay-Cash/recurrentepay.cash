import { ReactNode } from "react";
import { Check, Lock } from "lucide-react";
import Card from "./ui/card";
import Amount from "./ui/amount";
import { UnitKey } from "@/lib/units";
import { PeriodUnit, humanizePeriod } from "@/lib/period";

export interface PlanCardData {
  title: string;
  description?: string;
  benefits?: string[];
  amountMinor: string;
  unit: UnitKey;
  periodValue: number;
  periodUnit: PeriodUnit;
  settlementNote?: string;
  note?: string;
}

export default function PlanCard({
  plan,
  action,
}: {
  plan: PlanCardData;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <h3 className="text-title text-ink">{plan.title}</h3>
        <span className="flex items-baseline gap-1">
          <Amount
            minor={plan.amountMinor}
            unit={plan.unit}
            className="text-title text-ink"
          />
          <span className="text-body-sm text-ink-muted">
            / {humanizePeriod(plan.periodValue, plan.periodUnit)}
          </span>
        </span>
      </div>

      {plan.description && (
        <p className="text-body-sm text-ink-muted">{plan.description}</p>
      )}

      {plan.settlementNote && (
        <p className="text-body-sm text-ink-subtle">{plan.settlementNote}</p>
      )}

      {plan.note && (
        <p className="flex items-center gap-1.5 text-body-sm text-ink-subtle">
          <Lock className="h-3.5 w-3.5" />
          {plan.note}
        </p>
      )}

      {plan.benefits && plan.benefits.length > 0 && (
        <ul className="space-y-1 text-body-sm text-ink">
          {plan.benefits.map((benefit) => (
            <li key={benefit} className="flex gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600 dark:text-green-300" />
              {benefit}
            </li>
          ))}
        </ul>
      )}

      {action && <div className="mt-auto pt-1">{action}</div>}
    </Card>
  );
}