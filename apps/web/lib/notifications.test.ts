import { describe, expect, it } from "vitest";
import type { NotificationView } from "@/lib/txserver";
import {
  describe as describeNotice,
  formatTimestamp,
  noticeKind,
  toNotice,
} from "./notifications";

function note(
  type: string,
  payload: Record<string, unknown> = {},
): NotificationView {
  return {
    id: 7,
    subscriptionId: "a".repeat(64),
    type,
    payload,
    createdAt: 1_709_251_200,
    deliveredAt: null,
    deliveryAttempts: 0,
  };
}

describe("notification presentation", () => {
  it("maps success/warning/info kinds", () => {
    expect(noticeKind("pull_success")).toBe("success");
    expect(noticeKind("fund_success")).toBe("success");
    expect(noticeKind("withdraw_success")).toBe("success");
    expect(noticeKind("paused")).toBe("warning");
    expect(noticeKind("buffer_warning")).toBe("warning");
    expect(noticeKind("auto_cancel_warning")).toBe("warning");
    expect(noticeKind("created")).toBe("info");
    expect(noticeKind("something_new")).toBe("info");
  });

  it("describes a pull success with the settled period count", () => {
    const { title, detail } = describeNotice("pull_success", {
      periodsSettled: "3",
      txid: "ab",
    });
    expect(title).toContain("3 period");
    expect(detail).toContain("ab");
  });

  it("describes an auto-cancel warning with the inactive periods", () => {
    const { title, detail } = describeNotice("auto_cancel_warning", {
      inactivePeriods: "2",
    });
    expect(title).toContain("Auto-cancel");
    expect(detail).toContain("2");
  });

  it("falls back to a humanized type for an unknown event", () => {
    expect(describeNotice("weird_event", {}).title).toBe("weird event");
  });

  it("formats a timestamp", () => {
    expect(formatTimestamp(0)).toMatch(/19(69|70)/);
  });

  it("maps a notification to a notice model", () => {
    const model = toNotice(note("fund_success", { coverageDelta: "2" }));
    expect(model.id).toBe("7");
    expect(model.kind).toBe("success");
    expect(model.subscriptionId).toBe("a".repeat(64));
  });
});
