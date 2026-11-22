"use client";

import { Input } from "./ui/field";
import { PeriodUnit, humanizePeriod } from "@/lib/period";

/**
 * Duration input + unit select. The unit list is passed in: production offers days
 * only; the demo adds minutes (min 10) and hours.
 */
export default function PeriodField({
  value,
  unit,
  units,
  invalid,
  onValueChange,
  onUnitChange,
}: {
  value: number;
  unit: PeriodUnit;
  units: PeriodUnit[];
  invalid?: boolean;
  onValueChange: (value: number) => void;
  onUnitChange: (unit: PeriodUnit) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <Input
          type="number"
          min={unit === "minutes" ? 10 : 1}
          value={Number.isFinite(value) ? value : ""}
          onChange={(event) => onValueChange(Number(event.target.value))}
          aria-invalid={invalid || undefined}
          className="w-24"
        />
        <select
          value={unit}
          onChange={(event) => onUnitChange(event.target.value as PeriodUnit)}
          className="h-10 rounded-md border border-border bg-paper px-3 text-body text-ink focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-focus/50"
        >
          {units.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
      </div>
      <p className="text-body-sm text-ink-muted">
        = {humanizePeriod(value, unit)}
      </p>
    </div>
  );
}