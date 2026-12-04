export type PeriodUnit = "minutes" | "hours" | "days";

export const PERIOD_SECONDS: Record<PeriodUnit, number> = {
  minutes: 60,
  hours: 3600,
  days: 86400,
};

/** Demo minimum: a subscription period may not be shorter than 10 minutes. */
export const MIN_MINUTES = 10;

export function periodToSeconds(value: number, unit: PeriodUnit): number {
  return Math.round(value * PERIOD_SECONDS[unit]);
}

export function humanizePeriod(value: number, unit: PeriodUnit): string {
  if (unit === "minutes") return `${value} min`;
  if (unit === "hours") return `${value} h`;
  return `${value} day${value === 1 ? "" : "s"}`;
}

export function isValidPeriod(value: number, unit: PeriodUnit): boolean {
  if (!Number.isFinite(value) || value <= 0) return false;
  if (unit === "minutes" && value < MIN_MINUTES) return false;
  return true;
}