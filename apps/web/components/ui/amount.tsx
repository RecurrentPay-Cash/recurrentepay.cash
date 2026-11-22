import { UNITS, UnitKey, formatMinor } from "@/lib/units";
import { cn } from "@/lib/cn";

/**
 * Money display. Takes an integer minor-unit amount and formats it per the display
 * unit (BCH 8, tokens/USD 2, XAU 4). Tabular figures so stacked amounts never shift.
 */
export default function Amount({
  minor,
  unit,
  className,
}: {
  minor: bigint | number | string;
  unit: UnitKey;
  className?: string;
}) {
  return (
    <span className={cn("tabular-nums", className)}>
      <span className="font-medium">{formatMinor(minor, unit)}</span>
      <span className="ml-1 text-ink-muted">{UNITS[unit].symbol}</span>
    </span>
  );
}