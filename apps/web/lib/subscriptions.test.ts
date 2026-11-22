import { describe, expect, it } from "vitest";
import type { SubscriptionView } from "@/lib/txserver";
import {
  balanceFor,
  cardStatus,
  nextPaymentLabel,
  relativeFromNow,
  shortPkh,
  toCardModel,
  unitFor,
} from "./subscriptions";

const NOW = 1_700_000_000;

function view(overrides: Partial<SubscriptionView> = {}): SubscriptionView {
  return {
    stateCategory: "a".repeat(64),
    stateOutpoint: "aa:0",
    escrowOutpoint: "aa:1",
    assetType: "token",
    mode: 0,
    role: "supporter",
    supporterPkh: "11".repeat(20),
    supporteePkh: "22".repeat(20),
    servicePkh: "33".repeat(20),
    amount: "1000",
    amountNext: "1000",
    period: 30 * 86_400,
    periodNext: 30 * 86_400,
    lastPeriodTime: NOW - 10 * 86_400,
    escrow: "4000",
    status: "active",
    nextPaymentAt: NOW + 20 * 86_400,
    n: "0",
    m: "0",
    arrears: "0",
    payable: "0",
    owedPreSettle: "1000",
    futurePeriods: "4",
    ...overrides,
  };
}

describe("subscription view mapping", () => {
  it("picks the display unit by asset type", () => {
    expect(unitFor(view())).toBe("PUSD");
    expect(unitFor(view({ assetType: "oracle" }))).toBe("USD");
  });

  it("maps due to active and degraded to paused for the chip", () => {
    expect(cardStatus(view({ status: "active" }))).toBe("active");
    expect(cardStatus(view({ status: "due" }))).toBe("active");
    expect(cardStatus(view({ status: "paused" }))).toBe("paused");
    expect(cardStatus(view({ status: "degraded" }))).toBe("paused");
    expect(cardStatus(view({ status: "canceled" }))).toBe("canceled");
  });

  it("formats relative times", () => {
    expect(relativeFromNow(NOW + 20 * 86_400, NOW)).toBe("in 20 days");
    expect(relativeFromNow(NOW + 2 * 3600, NOW)).toBe("in 2 hours");
    expect(relativeFromNow(NOW + 30, NOW)).toBe("in 1 min");
    expect(relativeFromNow(NOW - 1, NOW)).toBe("now");
  });

  it("shows a due label and hides the next label when paused", () => {
    expect(nextPaymentLabel(view({ nextPaymentAt: NOW - 1 }), NOW)).toBe(
      "Payment due now",
    );
    expect(
      nextPaymentLabel(view({ status: "paused" }), NOW),
    ).toBeUndefined();
  });

  it("shows a token balance in the token unit", () => {
    expect(balanceFor(view(), "PUSD")).toEqual({ minor: "4000", unit: "PUSD" });
  });

  it("shows an oracle balance in BCH with an underlying equivalent", () => {
    const oracle = view({
      assetType: "oracle",
      amount: "1000",
      escrow: "400000",
      futurePeriods: "4",
    });
    expect(balanceFor(oracle, "USD")).toEqual({
      minor: "400000",
      unit: "BCH",
      equivalent: { minor: "4000", unit: "USD" },
    });
  });

  it("omits the balance when the escrow is empty", () => {
    expect(balanceFor(view({ escrow: "0" }), "PUSD")).toBeUndefined();
  });

  it("builds a card model with paused arrears", () => {
    const model = toCardModel(
      view({ status: "paused", arrears: "3", futurePeriods: "1" }),
      NOW,
      "supporter",
    );
    expect(model.status).toBe("paused");
    expect(model.pausedPeriods).toBe(3);
    expect(model.coveredPeriods).toBe(1);
    expect(model.periodDays).toBe(30);
    expect(model.title).toContain("Token plan");
  });

  it("adds a supporter subtitle for the supportee view", () => {
    const model = toCardModel(view(), NOW, "supportee");
    expect(model.subtitle).toContain("Supporter");
    expect(model.subtitle).toContain("…");
  });

  it("prefers the linked plan title when present", () => {
    const model = toCardModel(view({ planTitle: "Pro plan" }), NOW, "supporter");
    expect(model.title).toBe("Pro plan");
  });

  it("shortens pkhs", () => {
    expect(shortPkh("1111111111222222222233333333334444444444")).toBe(
      "1111…4444",
    );
    expect(shortPkh("short")).toBe("short");
  });
});
