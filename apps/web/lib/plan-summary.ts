/**
 * Map channel/plan data to the `PlanSummary` the subscribe wizard needs.
 *
 * The on-chain terms (`fundsCategory`, `supporteePkh`, `servicePkh`, `planId`)
 * come from the txserver channel/plan read once it is wired; until then they are
 * optional and the wizard reports precisely which term is missing. The platform
 * service pkh is sourced from web config (it is a platform constant).
 */
import type { PlanSummary } from "@/components/subscribe-wizard";
import type { Channel, ChannelPlan } from "@/lib/channels";
import { webConfig } from "@/lib/config";

export function toPlanSummary(channel: Channel, plan: ChannelPlan): PlanSummary {
  return {
    title: plan.title,
    description: plan.description,
    amountMinor: plan.amountMinor,
    unit: plan.unit,
    period: { value: plan.periodValue, unit: plan.periodUnit },
    mode: plan.mode,
    settlementNote: plan.settlementNote,
    fundsCategory: plan.fundsCategory,
    supporteePkh: channel.supporteePkh,
    servicePkh: channel.servicePkh ?? webConfig.servicePkh,
    planId: plan.txPlanId,
  };
}
