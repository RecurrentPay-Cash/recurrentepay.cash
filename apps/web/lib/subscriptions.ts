/**
 * Map txserver `SubscriptionView`s to the presentational props the design
 * components expect. Pure and unit-tested — the network/state plumbing lives in
 * the client components.
 *
 * Display units are a gap in the current API (the view carries `assetType`,
 * not the plan's display unit). Until the txserver exposes `unit`
 * (`txserver-requirements-dapp-handoff.md` §7) we fall back to USD for oracle
 * subs and PUSD for token subs.
 */
import type { UnitKey } from "@/lib/units";
import type { MoneyValue } from "@/lib/money";
import type { SubscriptionView } from "@/lib/txserver";
import type { SubscriptionStatus } from "@/components/ui/status-chip";

export interface SubscriptionCardModel {
  title: string;
  subtitle?: string;
  amountMinor: string;
  unit: UnitKey;
  periodDays: number;
  status: SubscriptionStatus;
  nextPaymentLabel?: string;
  pausedPeriods?: number;
  settlementNote?: string;
  balance?: MoneyValue;
  coveredPeriods?: number;
  role: "supporter" | "supportee";
}

const DAY = 86_400;

/** The display unit for a subscription (fallback until the API exposes it). */
export function unitFor(view: SubscriptionView): UnitKey {
  return view.assetType === "oracle" ? "USD" : "PUSD";
}

/** Map the server's richer status onto the design chip's three states. */
export function cardStatus(view: SubscriptionView): SubscriptionStatus {
  switch (view.status) {
    case "active":
    case "due":
      return "active";
    case "canceled":
      return "canceled";
    default:
      return "paused";
  }
}

/** A short, human title when the plan context is unavailable. */
export function fallbackTitle(view: SubscriptionView): string {
  const label = view.assetType === "oracle" ? "Oracle plan" : "Token plan";
  return `${label} · ${view.stateCategory.slice(0, 6)}`;
}

/** "in 12 days", "in 2 hours", "now". */
export function relativeFromNow(targetUnix: number, nowUnix: number): string {
  const delta = targetUnix - nowUnix;
  if (delta <= 0) return "now";
  const days = Math.floor(delta / DAY);
  if (days >= 1) return `in ${days} day${days === 1 ? "" : "s"}`;
  const hours = Math.floor(delta / 3600);
  if (hours >= 1) return `in ${hours} hour${hours === 1 ? "" : "s"}`;
  const minutes = Math.max(1, Math.floor(delta / 60));
  return `in ${minutes} min`;
}

/** The "next payment" line, role-aware. */
export function nextPaymentLabel(
  view: SubscriptionView,
  nowUnix: number,
): string | undefined {
  if (view.status === "paused" || view.status === "canceled") return undefined;
  if (view.nextPaymentAt <= nowUnix) return "Payment due now";
  return `Next payment ${relativeFromNow(view.nextPaymentAt, nowUnix)}`;
}

/**
 * The escrow balance as a `MoneyValue`.
 *
 * Token subs: escrow and amount share the token's base units.
 * Oracle subs: the escrow is sats (BCH) while `amount` is in the oracle's
 * underlying unit, so we show the BCH balance with an approximate equivalent
 * computed from the covered periods (`futurePeriods · amount`).
 */
export function balanceFor(
  view: SubscriptionView,
  unit: UnitKey,
): MoneyValue | undefined {
  const escrow = BigInt(view.escrow);
  if (escrow === 0n) return undefined;
  if (view.assetType === "oracle") {
    const covered = BigInt(view.futurePeriods) * BigInt(view.amount);
    return {
      minor: view.escrow,
      unit: "BCH",
      equivalent: { minor: covered.toString(), unit },
    };
  }
  return { minor: view.escrow, unit };
}

/** Build the card model for the dashboard. */
export function toCardModel(
  view: SubscriptionView,
  nowUnix: number,
  role: "supporter" | "supportee",
): SubscriptionCardModel {
  const unit = unitFor(view);
  const periodDays = Math.max(1, Math.round(view.period / DAY));
  return {
    title: view.planTitle ?? fallbackTitle(view),
    subtitle:
      role === "supportee"
        ? `Supporter ${shortPkh(view.supporterPkh)}`
        : undefined,
    amountMinor: view.amount,
    unit,
    periodDays,
    status: cardStatus(view),
    nextPaymentLabel: nextPaymentLabel(view, nowUnix),
    pausedPeriods: view.status === "paused" ? Number(view.arrears) : undefined,
    settlementNote:
      view.assetType === "oracle" ? "Settled in BCH via oracle" : undefined,
    balance: balanceFor(view, unit),
    coveredPeriods: Number(view.futurePeriods),
    role,
  };
}

/** Format a pkh as `abcd…1234`. */
export function shortPkh(pkh: string): string {
  if (pkh.length <= 10) return pkh;
  return `${pkh.slice(0, 4)}…${pkh.slice(-4)}`;
}
