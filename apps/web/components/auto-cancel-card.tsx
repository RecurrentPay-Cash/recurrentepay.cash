"use client";

import { useState } from "react";
import { ShieldCheck, ShieldOff } from "lucide-react";
import Button from "./ui/button";
import Card from "./ui/card";
import { cn } from "@/lib/cn";

/**
 * Auto-cancel is a supportee **channel-level** setting — never a per-sub action.
 * Shown once per channel; the threshold is in inactive periods.
 */
export default function AutoCancelCard({
  defaultOn = false,
  threshold = 3,
  graceSeconds = 0,
  onSave,
}: {
  defaultOn?: boolean;
  threshold?: number;
  graceSeconds?: number;
  /** Persist the policy (channel-level). When omitted the card is local-only. */
  onSave?: (policy: {
    thresholdPeriods: number;
    graceSeconds: number;
    enabled: boolean;
  }) => Promise<void> | void;
}) {
  const [on, setOn] = useState(defaultOn);
  const [editing, setEditing] = useState(false);
  const [periods, setPeriods] = useState(threshold);

  function save(next: { enabled?: boolean; thresholdPeriods?: number }) {
    void onSave?.({
      thresholdPeriods: next.thresholdPeriods ?? periods,
      graceSeconds,
      enabled: next.enabled ?? on,
    });
  }

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "mt-0.5 rounded-md p-1.5",
              on
                ? "bg-green-50 text-green-800 dark:bg-green-900/40 dark:text-green-200"
                : "bg-paper-muted text-ink-subtle",
            )}
          >
            {on ? (
              <ShieldCheck className="h-5 w-5" />
            ) : (
              <ShieldOff className="h-5 w-5" />
            )}
          </span>
          <div>
            <h3 className="text-title text-ink">
              Auto-cancel{" "}
              <span className="whitespace-nowrap text-body-sm font-normal text-ink-muted">
                channel setting
              </span>
            </h3>
            <p className="mt-0.5 text-body-sm text-ink-muted">
              Applies to{" "}
              <strong className="text-ink">
                every subscription in this channel
              </strong>{" "}
              — not a single sub.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Auto-cancel"
          onClick={() => {
            const next = !on;
            setOn(next);
            save({ enabled: next });
          }}
          className={cn(
            "inline-flex h-6 w-11 shrink-0 items-center rounded-pill transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
            on ? "bg-cyan-500" : "bg-border",
          )}
        >
          <span
            className={cn(
              "ml-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform",
              on ? "translate-x-5" : "translate-x-0",
            )}
          />
        </button>
      </div>

      <p className="mt-3 text-body-sm text-ink-muted">
        {on ? (
          <>
            If a subscription is paused for{" "}
            <strong className="text-ink">{periods} inactive periods</strong>, it
            is cancelled automatically. Both parties get a pre-fire
            notification, and the supporter has a grace window to reactivate —
            reactivating cancels the policy.
          </>
        ) : (
          "Off — lapsed subscriptions stay paused until you or the supporter acts."
        )}
      </p>

      <div className="mt-3 flex items-center gap-2">
        {editing ? (
          <>
            <input
              type="number"
              min={1}
              value={periods}
              onChange={(e) =>
                setPeriods(Math.max(1, Number(e.target.value) || 1))
              }
              className="h-9 w-20 rounded-md border border-border bg-paper px-2 text-body text-ink focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-focus/50"
            />
            <span className="text-body-sm text-ink-muted">
              inactive periods
            </span>
            <Button
              size="sm"
              onClick={() => {
                setEditing(false);
                save({ thresholdPeriods: periods });
              }}
            >
              Save
            </Button>
          </>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setEditing(true)}
          >
            Change setting
          </Button>
        )}
      </div>
    </Card>
  );
}