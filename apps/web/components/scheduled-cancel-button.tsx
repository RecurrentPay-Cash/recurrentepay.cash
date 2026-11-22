"use client";

/**
 * Boundary-gated cancel. The app only **requests** the schedule from the
 * txserver (`POST /subscriptions/:id/scheduled-cancel`); it never builds or holds
 * the cancel transaction. `DELETE …/scheduled-cancel` revokes it before the
 * boundary.
 */
import { useState } from "react";
import Button, { ButtonSize, ButtonVariant } from "./ui/button";
import Dialog from "./ui/dialog";
import CancelCard, { CancelRole } from "./cancel-card";
import { useToast } from "./ui/toast";
import { txserver, type SubscriptionView } from "@/lib/txserver";
import { unitFor } from "@/lib/subscriptions";

const DAY = 86_400;

function boundaryLabel(view: SubscriptionView, now: number): string {
  const at = Math.max(now, view.nextPaymentAt);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(at * 1000));
}

function boundaryInLabel(view: SubscriptionView, now: number): string {
  const delta = Math.max(0, view.nextPaymentAt - now);
  if (delta === 0) return "immediately";
  const days = Math.round(delta / DAY);
  return days >= 1 ? `in ${days} day${days === 1 ? "" : "s"}` : "within a day";
}

export default function ScheduledCancelButton({
  view,
  size = "sm",
  variant = "secondary",
  label = "Cancel",
}: {
  view: SubscriptionView;
  size?: ButtonSize;
  variant?: ButtonVariant;
  label?: string;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const now = Math.floor(Date.now() / 1000);
  const role: CancelRole = view.role === "supportee" ? "supportee" : "supporter";

  async function schedule() {
    setBusy(true);
    try {
      await txserver.scheduleCancel(view.stateCategory);
      setPending(true);
      toast("Cancel scheduled for the period boundary");
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Could not schedule the cancel",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    setBusy(true);
    try {
      await txserver.revokeCancel(view.stateCategory);
      setPending(false);
      toast("Scheduled cancel revoked", "info");
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Could not revoke the cancel",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button size={size} variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Cancel subscription"
        description={`${view.stateCategory.slice(0, 8)}… · as ${role}`}
      >
        <CancelCard
          role={role}
          title={`Subscription ${view.stateCategory.slice(0, 8)}…`}
          amountMinor={view.amount}
          unit={unitFor(view)}
          periodDays={Math.max(1, Math.round(view.period / DAY))}
          boundaryLabel={boundaryLabel(view, now)}
          boundaryInLabel={boundaryInLabel(view, now)}
          pending={pending ? { boundaryLabel: boundaryLabel(view, now) } : undefined}
          onSchedule={() => void schedule()}
          onNotNow={() => setOpen(false)}
          onRevoke={() => void revoke()}
        />
        {busy && (
          <p className="mt-3 text-body-sm text-ink-subtle" role="status">
            Working…
          </p>
        )}
      </Dialog>
    </>
  );
}
