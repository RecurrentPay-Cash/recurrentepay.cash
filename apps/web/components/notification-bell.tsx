"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useWallet } from "./wallet-provider";
import { useNotifications } from "@/lib/use-subscriptions";
import { countUnread, loadReadIds, READ_CHANGED_EVENT } from "@/lib/notification-read";

export default function NotificationBell() {
  const wallet = useWallet();
  const { data, refetch } = useNotifications();
  const [read, setRead] = useState<Set<string>>(new Set());

  useEffect(() => {
    setRead(loadReadIds());
    const onChange = () => {
      setRead(loadReadIds());
      void refetch();
    };
    window.addEventListener(READ_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(READ_CHANGED_EVENT, onChange);
  }, [refetch]);

  const unread =
    wallet.session === null || data === null
      ? 0
      : data.some((notification) => typeof notification.unread === "boolean")
        ? data.filter((notification) => notification.unread !== false).length
        : countUnread(data, read);

  return (
    <Link
      href="/notifications"
      aria-label={
        unread > 0 ? `Notifications (${unread} unread)` : "Notifications"
      }
      className="relative inline-flex h-9 w-9 items-center justify-center rounded-pill border border-border bg-paper-muted text-ink-muted hover:text-ink"
    >
      <Bell className="h-4 w-4" />
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-white">
          {unread}
        </span>
      )}
    </Link>
  );
}
