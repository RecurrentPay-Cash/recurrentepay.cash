import { describe, expect, it } from "vitest";
import { periodFromSeconds, planFromView } from "./channel-data";
import type { PlanView } from "@/lib/txserver";

function plan(overrides: Partial<PlanView> = {}): PlanView {
  return {
    id: 5,
    channelId: 1,
    title: "Pro",
    description: "Pro tier",
    amount: "1000",
    period: 30 * 86_400,
    asset: "ab".repeat(32),
    benefits: ["a"],
    defaultMode: 1,
    visible: true,
    unit: "PUSD",
    ...overrides,
  };
}

describe("periodFromSeconds", () => {
  it("returns days for exact day multiples", () => {
    expect(periodFromSeconds(30 * 86_400)).toEqual({ value: 30, unit: "days" });
  });
  it("returns hours for exact hour multiples", () => {
    expect(periodFromSeconds(2 * 3600)).toEqual({ value: 2, unit: "hours" });
  });
  it("returns minutes otherwise", () => {
    expect(periodFromSeconds(90)).toEqual({ value: 2, unit: "minutes" });
  });
});

describe("planFromView", () => {
  it("maps a token plan with its category and unit", () => {
    const mapped = planFromView(plan());
    expect(mapped.unit).toBe("PUSD");
    expect(mapped.periodValue).toBe(30);
    expect(mapped.periodUnit).toBe("days");
    expect(mapped.mode).toBe("B");
    expect(mapped.fundsCategory).toBe("ab".repeat(32));
    expect(mapped.txPlanId).toBe(5);
    expect(mapped.amountMinor).toBe("1000");
  });

  it("maps an oracle plan (BCH asset) without a token category", () => {
    const mapped = planFromView(plan({ asset: "BCH", unit: "USD" }));
    expect(mapped.unit).toBe("USD");
    expect(mapped.fundsCategory).toBeUndefined();
    expect(mapped.settlementNote).toMatch(/oracle/i);
  });

  it("falls back to a unit derived from the asset when unset", () => {
    expect(planFromView(plan({ unit: null, asset: "BCH" })).unit).toBe("USD");
    expect(planFromView(plan({ unit: null })).unit).toBe("PUSD");
  });

  it("maps mode A from defaultMode 0", () => {
    expect(planFromView(plan({ defaultMode: 0 })).mode).toBe("A");
  });
});
