/**
 * Server-side channel loader.
 *
 * Reads the public channel + its visible plans from the txserver
 * (`GET /offchain/channels/:id`, handoff §4) and maps them to the design's
 * `Channel`/`ChannelPlan` shapes. Falls back to the bundled demo channels when
 * the txserver is unreachable or the endpoint is not deployed yet, so the
 * marketing/design pages keep rendering.
 *
 * Server-only: uses `fetch` with `no-store`.
 */
import { webConfig } from "@/lib/config";
import { getChannel as staticChannel, type Channel, type ChannelPlan } from "@/lib/channels";
import { pkhFromAddress } from "@/lib/wallet/derive";
import type { ChannelView, PlanView } from "@/lib/txserver";
import type { UnitKey } from "@/lib/units";
import type { PeriodUnit } from "@/lib/period";

const UNITS = new Set<string>(["BCH", "PUSD", "MUSD", "USD", "XAU"]);

function isUnit(value: string | null): value is UnitKey {
  return value !== null && UNITS.has(value);
}

function isHex64(value: string): boolean {
  return /^[0-9a-f]{64}$/i.test(value);
}

/** Split a period in seconds into a display value/unit (days when exact). */
export function periodFromSeconds(seconds: number): {
  value: number;
  unit: PeriodUnit;
} {
  if (seconds % 86_400 === 0) {
    return { value: Math.max(1, seconds / 86_400), unit: "days" };
  }
  if (seconds % 3600 === 0) {
    return { value: Math.max(1, seconds / 3600), unit: "hours" };
  }
  return { value: Math.max(1, Math.round(seconds / 60)), unit: "minutes" };
}

function fallbackUnit(asset: string): UnitKey {
  return asset === "BCH" ? "USD" : "PUSD";
}

/** Map a txserver plan to the design's `ChannelPlan`. */
export function planFromView(
  plan: PlanView,
  tokenCategories: Partial<Record<UnitKey, string>> = webConfig.tokenCategories,
): ChannelPlan {
  const unit = isUnit(plan.unit) ? plan.unit : fallbackUnit(plan.asset);
  const period = periodFromSeconds(plan.period);
  // The funds category is the plan's `asset` when it is a real category; the demo
  // seed uses the coarse `'token'`, so fall back to the known stablecoin category
  // for the display unit (PUSD/MUSD from env).
  const fundsCategory =
    isHex64(plan.asset) ? plan.asset : (tokenCategories[unit] ?? undefined);
  return {
    id: String(plan.id),
    title: plan.title,
    description: plan.description ?? "",
    benefits: plan.benefits ?? [],
    amountMinor: plan.amount,
    unit,
    periodValue: period.value,
    periodUnit: period.unit,
    mode: plan.defaultMode === 0 ? "A" : "B",
    visible: plan.visible,
    settlementNote:
      unit === "USD" || unit === "XAU" ? "Settled in BCH via oracle" : undefined,
    fundsCategory,
    txPlanId: plan.id,
  };
}

/** Map a txserver channel to the design's `Channel`. */
export function channelFromView(view: ChannelView): Channel {
  return {
    id: String(view.id),
    title: view.title,
    description: view.description ?? "",
    cover: view.cover ?? undefined,
    plans: view.plans.map((plan) => planFromView(plan)),
    messages: {},
    supporteePkh: view.payoutAddress
      ? (pkhFromAddress(view.payoutAddress) ?? undefined)
      : undefined,
    servicePkh: webConfig.servicePkh,
  };
}

/** Load a channel from the txserver, falling back to the bundled demo channel. */
export async function loadChannel(id: string): Promise<Channel | undefined> {
  if (/^\d+$/.test(id)) {
    try {
      const response = await fetch(
        `${webConfig.txserverUrl}/offchain/channels/${id}`,
        { cache: "no-store" },
      );
      if (response.ok) {
        return channelFromView((await response.json()) as ChannelView);
      }
    } catch {
      // Network/endpoint unavailable — fall through to the static demo data.
    }
  }
  return staticChannel(id);
}
