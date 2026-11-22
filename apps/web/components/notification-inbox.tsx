"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Bell, CheckCircle2 } from "lucide-react";
import Button from "./ui/button";
import EmptyState from "./ui/empty-state";
import Card from "./ui/card";
import ConnectionBanner from "./connection-banner";
import { cn } from "@/lib/cn";
import { useWallet } from "./wallet-provider";
import { useNotifications } from "@/lib/use-subscriptions";
import { toNotice, type NoticeKind } from "@/lib/notifications";
import {
  loadReadIds,
  saveReadIds,
  READ_CHANGED_EVENT,
} from "@/lib/notification-read";
import { txserver } from "@/lib/txserver";

const icons: Record<NoticeKind, typeof Bell> = {
  success: CheckCircle2,
  warning: AlertTriangle,
  info: Bell,
};

const colors: Record<NoticeKind, string> = {
  success: "text-green-800 dark:text-green-300",
  warning: "text-[#8a5a00] dark:text-[#f5c66b]",
  info: "text-cyan-700 dark:text-cyan-200",
};

export default function NotificationInbox() {
  const wallet = useWallet();
  const { data, loading, error, refetch } = useNotifications();
  const [read, setRead] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<"all" | "unread">("all");

  useEffect(() => {
    setRead(loadReadIds());
  }, []);

  const items = useMemo(
    () =>
      (data ?? []).map((notification) => {
        const notice = toNotice(notification);
        const isRead =
          typeof notification.unread === "boolean"
            ? !notification.unread
            : read.has(notice.id);
        return {
          ...notice,
          href: `/subscriptions/${notice.subscriptionId}`,
          read: isRead,
        };
      }),
    [data, read],
  );

  const serverReadState = (data ?? []).some(
    (notification) => typeof notification.unread === "boolean",
  );
  const unread = items.filter((item) => !item.read).length;
  const visible =
    filter === "unread" ? items.filter((item) => !item.read) : items;

  function persist(next: Set<string>) {
    setRead(next);
    saveReadIds(next);
  }

  async function toggleRead(id: string) {
    if (serverReadState) {
      try {
        await txserver.markNotificationRead(id);
        await refetch();
        window.dispatchEvent(new Event(READ_CHANGED_EVENT));
      } catch {
        // Leave the row as-is; the next poll reconciles.
      }
      return;
    }
    const next = new Set(read);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    persist(next);
  }

  async function markAllRead() {
    if (serverReadState) {
      try {
        await txserver.markAllNotificationsRead();
        await refetch();
        window.dispatchEvent(new Event(READ_CHANGED_EVENT));
      } catch {
        // Leave the rows as-is; the next poll reconciles.
      }
      return;
    }
    const next = new Set(read);
    for (const item of items) next.add(item.id);
    persist(next);
  }

  if (!wallet.connected) {
    return (
      <EmptyState
        icon={<Bell className="h-8 w-8" />}
        title="Connect a wallet"
        description="Notifications are scoped to your wallet. Connect and sign in to see them."
      />
    );
  }

  if (wallet.session === null) {
    return (
      <Card className="space-y-3 p-6">
        <h2 className="text-title text-ink">Sign in required</h2>
        <p className="text-body-sm text-ink-muted">
          {wallet.authError ?? "Sign the challenge to load your notifications."}
        </p>
        <Button onClick={() => void wallet.authenticate()}>Sign in</Button>
      </Card>
    );
  }

  if (loading) {
    return (
      <p className="text-body-sm text-ink-muted" role="status">
        Loading notifications…
      </p>
    );
  }

  if (error) {
    return <ConnectionBanner onRetry={() => void refetch()} />;
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={cn(
              "rounded-pill px-3 py-1 text-body-sm",
              filter === "all"
                ? "bg-cyan-500 text-on-accent"
                : "border border-border bg-paper text-ink-muted hover:text-ink",
            )}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setFilter("unread")}
            className={cn(
              "rounded-pill px-3 py-1 text-body-sm",
              filter === "unread"
                ? "bg-cyan-500 text-on-accent"
                : "border border-border bg-paper text-ink-muted hover:text-ink",
            )}
          >
            Unread{unread > 0 ? ` (${unread})` : ""}
          </button>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={markAllRead}
          disabled={unread === 0}
        >
          Mark all as read
        </Button>
      </div>

      {visible.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<Bell className="h-8 w-8" />}
            title="You're all caught up"
            description="No unread notifications right now."
          />
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {visible.map((item) => {
            const Icon = icons[item.kind];
            return (
              <li
                key={item.id}
                className={cn(
                  "rounded-xl border bg-paper p-4",
                  item.read ? "border-border" : "border-cyan-500/40",
                )}
              >
                <div className="flex gap-3">
                  <Icon
                    className={cn("mt-0.5 h-5 w-5 shrink-0", colors[item.kind])}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-body font-medium text-ink">
                        {item.title}
                      </p>
                      <span className="text-body-sm text-ink-subtle">
                        {item.time}
                      </span>
                    </div>
                    {item.detail && (
                      <p className="mt-0.5 text-body-sm text-ink-muted">
                        {item.detail}
                      </p>
                    )}
                    <div className="mt-2 flex gap-3 text-body-sm">
                      <Link
                        href={item.href}
                        className="text-link hover:underline"
                      >
                        View
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleRead(item.id)}
                        className="text-ink-muted hover:text-ink"
                      >
                        {item.read ? "Mark unread" : "Mark read"}
                      </button>
                    </div>
                  </div>
                  {!item.read && (
                    <span
                      aria-label="Unread"
                      className="mt-1 h-2 w-2 shrink-0 rounded-full bg-cyan-500"
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
