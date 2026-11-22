"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Bell, CheckCircle2 } from "lucide-react";
import Button from "./ui/button";
import EmptyState from "./ui/empty-state";
import { cn } from "@/lib/cn";

type Kind = "success" | "warning" | "info";

interface InboxItem {
  id: string;
  kind: Kind;
  title: string;
  detail?: string;
  time: string;
  href?: string;
  read: boolean;
}

const INITIAL: InboxItem[] = [
  {
    id: "n1",
    kind: "warning",
    title: "Pull failed — Pro plan is paused",
    detail:
      "The escrow was short by 0.00015 BCH. The next pull retries automatically; reactivate to resume.",
    time: "2h ago",
    href: "/subscriptions/sub_9f?role=supporter&status=paused",
    read: false,
  },
  {
    id: "n2",
    kind: "success",
    title: "Pull succeeded — 10.00 USD",
    detail: "Paid to Alice's Studio, automatically.",
    time: "Mar 1",
    href: "/subscriptions/sub_9f?role=supporter",
    read: false,
  },
  {
    id: "n3",
    kind: "warning",
    title: "Auto-cancel warning — Weekly newsletter",
    detail:
      "Paused for 2 inactive periods. The channel auto-cancel policy fires after 3.",
    time: "1d ago",
    href: "/subscriptions/sub_9f?role=supporter&status=paused",
    read: false,
  },
  {
    id: "n4",
    kind: "info",
    title: "Terms change proposal",
    detail: "Alice proposed 10.00 → 15.00 USD / 30 days. Review the diff.",
    time: "2d ago",
    href: "/demo?tab=consent",
    read: true,
  },
  {
    id: "n5",
    kind: "info",
    title: "Cancel scheduled",
    detail: "Pro plan cancels at Mar 3, 2026 (in 12 days). You can revoke it.",
    time: "3d ago",
    href: "/subscriptions/sub_9f?role=supporter",
    read: true,
  },
  {
    id: "n6",
    kind: "info",
    title: "Subscription created",
    detail: "State NFT minted and the escrow was co-created.",
    time: "Jan 1",
    read: true,
  },
];

const icons: Record<Kind, typeof Bell> = {
  success: CheckCircle2,
  warning: AlertTriangle,
  info: Bell,
};

const colors: Record<Kind, string> = {
  success: "text-green-800 dark:text-green-300",
  warning: "text-[#8a5a00] dark:text-[#f5c66b]",
  info: "text-cyan-700 dark:text-cyan-200",
};

export default function NotificationInbox() {
  const [items, setItems] = useState<InboxItem[]>(INITIAL);
  const [filter, setFilter] = useState<"all" | "unread">("all");

  const unread = items.filter((item) => !item.read).length;
  const visible =
    filter === "unread" ? items.filter((item) => !item.read) : items;

  function toggleRead(id: string) {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, read: !item.read } : item,
      ),
    );
  }

  function markAllRead() {
    setItems((prev) => prev.map((item) => ({ ...item, read: true })));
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
                  item.read
                    ? "border-border"
                    : "border-cyan-500/40",
                )}
              >
                <div className="flex gap-3">
                  <Icon
                    className={cn(
                      "mt-0.5 h-5 w-5 shrink-0",
                      colors[item.kind],
                    )}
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
                      {item.href && (
                        <Link
                          href={item.href}
                          className="text-link hover:underline"
                        >
                          View
                        </Link>
                      )}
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