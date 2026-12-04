/**
 * Notification presentation.
 *
 * The txserver emits stable `type` strings (see
 * `apps/txserver/src/scheduler/scheduler.service.ts`, `cancel/*`,
 * `subscription/transition-detector.ts`). This module maps a raw
 * `NotificationView` to the design components' `Notice`/inbox shapes, so the UI
 * never switches on the raw payload.
 */
import type { NotificationView } from "@/lib/txserver";

export type NoticeKind = "success" | "warning" | "info";

/** The known event types emitted by the txserver. */
export type NotificationType =
  | "pull_success"
  | "fund_success"
  | "withdraw_success"
  | "reactivate_success"
  | "paused"
  | "buffer_warning"
  | "auto_cancel_warning"
  | "stray_value_notice"
  | "created"
  | "canceled"
  | "modify"
  | "setPkh"
  | "migrate";

const KIND_BY_TYPE: Record<string, NoticeKind> = {
  pull_success: "success",
  fund_success: "success",
  withdraw_success: "success",
  reactivate_success: "success",
  paused: "warning",
  buffer_warning: "warning",
  auto_cancel_warning: "warning",
  stray_value_notice: "warning",
  created: "info",
  canceled: "info",
  modify: "info",
  setPkh: "info",
  migrate: "info",
};

/** The UI kind for a notification type (defaults to `info`). */
export function noticeKind(type: string): NoticeKind {
  return KIND_BY_TYPE[type] ?? "info";
}

function str(payload: Record<string, unknown>, key: string): string | undefined {
  const value = payload[key];
  return value === undefined || value === null ? undefined : String(value);
}

/** A short title + detail for a notification, from its type and payload. */
export function describe(type: string, payload: Record<string, unknown>): {
  title: string;
  detail?: string;
} {
  const periods = str(payload, "periodsSettled");
  switch (type) {
    case "pull_success":
      return {
        title: periods ? `Pull succeeded — ${periods} period(s)` : "Pull succeeded",
        detail: str(payload, "txid") ? `Tx ${str(payload, "txid")}` : undefined,
      };
    case "fund_success":
      return {
        title: "Top-up received",
        detail: str(payload, "coverageDelta")
          ? `Coverage increased by ${str(payload, "coverageDelta")}`
          : undefined,
      };
    case "withdraw_success":
      return {
        title: "Withdraw complete",
        detail: str(payload, "periodsRetained")
          ? `${str(payload, "periodsRetained")} period(s) retained for the supportee`
          : undefined,
      };
    case "reactivate_success":
      return {
        title: "Subscription reactivated",
        detail: str(payload, "periodsWaived")
          ? `${str(payload, "periodsWaived")} period(s) waived`
          : undefined,
      };
    case "paused":
      return {
        title: "Subscription paused",
        detail: "The escrow is below what the elapsed periods require.",
      };
    case "buffer_warning":
      return {
        title: "Top-up recommended",
        detail: "The balance is close to the next requirement.",
      };
    case "auto_cancel_warning":
      return {
        title: "Auto-cancel warning",
        detail: str(payload, "inactivePeriods")
          ? `Paused for ${str(payload, "inactivePeriods")} inactive period(s).`
          : undefined,
      };
    case "stray_value_notice":
      return {
        title: "Stray value handled",
        detail: "Value sent to the covenant address was swept automatically.",
      };
    case "created":
      return { title: "Subscription created" };
    case "canceled":
      return { title: "Subscription canceled" };
    case "modify":
      return { title: "Terms changed" };
    case "setPkh":
      return { title: "Payout address changed" };
    case "migrate":
      return { title: "Asset migrated" };
    default:
      return { title: type.replace(/_/g, " ") };
  }
}

/** Absolute date (`Mar 1, 2026`) for a unix-seconds timestamp. */
export function formatTimestamp(unix: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(unix * 1000));
}

export interface NoticeModel {
  id: string;
  kind: NoticeKind;
  title: string;
  detail?: string;
  time: string;
  subscriptionId: string;
}

/** Map a raw notification to the `NotificationList` notice shape. */
export function toNotice(notification: NotificationView): NoticeModel {
  const { title, detail } = describe(notification.type, notification.payload);
  return {
    id: String(notification.id),
    kind: noticeKind(notification.type),
    title,
    detail,
    time: formatTimestamp(notification.createdAt),
    subscriptionId: notification.subscriptionId,
  };
}
