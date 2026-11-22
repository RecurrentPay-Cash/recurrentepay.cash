"use client";

import Link from "next/link";
import { Bell } from "lucide-react";

export default function NotificationBell() {
  // Mock unread count; wire to the txserver notifications endpoint later.
  const unread = 3;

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