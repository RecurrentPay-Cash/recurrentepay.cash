import type { Metadata } from "next";
import Navbar from "@/components/navbar";
import NotificationInbox from "@/components/notification-inbox";

export default function NotificationsPage() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-display text-ink">Notifications</h1>
        <p className="mt-1 text-body text-ink-muted">
          Pull results, config changes, auto-cancel warnings, and proposals.
        </p>
        <div className="mt-6">
          <NotificationInbox />
        </div>
      </main>
    </>
  );
}

export const metadata: Metadata = { title: "Notifications" };
