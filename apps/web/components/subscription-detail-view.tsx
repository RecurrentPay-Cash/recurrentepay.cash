"use client";

/**
 * Subscription detail (client). Reads the live subscription + its notification
 * history from the txserver. Wallet-signed actions (fund/withdraw/reactivate)
 * are added in the actions phase; the boundary-scheduled cancel is live here.
 */
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import Navbar from "@/components/navbar";
import StatusChip from "@/components/ui/status-chip";
import Card from "@/components/ui/card";
import Amount from "@/components/ui/amount";
import Button from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import SubTerms from "@/components/sub-terms";
import PullHistory, { type PullEntry } from "@/components/pull-history";
import NotificationList from "@/components/notification-list";
import ConnectionBanner from "@/components/connection-banner";
import ScheduledCancelButton from "@/components/scheduled-cancel-button";
import SubscriptionActions from "@/components/subscription-actions";
import { useWallet } from "@/components/wallet-provider";
import { useSubscription, usePulls } from "@/lib/use-subscriptions";
import {
  cardStatus,
  fallbackTitle,
  relativeFromNow,
  unitFor,
} from "@/lib/subscriptions";
import { formatTimestamp, toNotice } from "@/lib/notifications";
import type {
  NotificationView,
  PullView,
  SubscriptionView,
} from "@/lib/txserver";

function pullEntries(view: SubscriptionView, pulls: PullView[]): PullEntry[] {
  const settleUnit = view.assetType === "oracle" ? "BCH" : unitFor(view);
  return pulls.map((pull) => {
    const status: PullEntry["status"] =
      pull.status === "failed"
        ? "failed"
        : pull.status === "accepted" || pull.status === "confirmed"
          ? "paid"
          : "retrying";
    return {
      id: String(pull.id),
      date: formatTimestamp(pull.broadcastAt),
      amountMinor: pull.gross,
      unit: settleUnit,
      txid: pull.txid,
      status,
    };
  });
}

function DetailBody({
  view,
  pulls,
  onChanged,
}: {
  view: SubscriptionView;
  pulls: PullView[];
  onChanged?: () => void;
}) {
  const wallet = useWallet();
  const role = view.role === "supportee" ? "supportee" : "supporter";
  const unit = unitFor(view);
  const status = cardStatus(view);
  const now = Math.floor(Date.now() / 1000);
  const history = (view.history ?? []) as NotificationView[];
  const notices = history.slice(0, 8).map(toNotice);
  const pullList = pullEntries(view, pulls);
  const title = view.planTitle ?? fallbackTitle(view);
  const isPaused = view.status === "paused";
  const boundary = Math.max(now, view.nextPaymentAt);
  const boundaryInLabel =
    boundary <= now ? "immediately" : relativeFromNow(boundary, now);

  return (
    <>
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1 text-body-sm text-link hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Dashboard
      </Link>

        <header className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-label uppercase text-ink-subtle">
              {role === "supportee" ? "Supportee" : "Supporter"}
            </p>
            <h1 className="mt-1 text-display text-ink">{title}</h1>
            <p className="mt-1 text-body text-ink-muted">
              <Amount minor={view.amount} unit={unit} /> /{" "}
              {Math.max(1, Math.round(view.period / 86_400))} days
              {view.assetType === "oracle" ? " · settled in BCH via oracle" : ""}
            </p>
            <p className="mt-1 truncate font-mono text-body-sm text-ink-subtle">
              {view.stateCategory}
            </p>
          </div>
          <StatusChip
            status={status}
            label={view.status === "degraded" ? "Oracle degraded" : undefined}
          />
        </header>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-6">
            <SubTerms
              amountMinor={view.amount}
              unit={unit}
              periodLabel={`${Math.max(1, Math.round(view.period / 86_400))} days`}
              mode={view.mode === 0 ? "A" : "B"}
              denomination={
                view.assetType === "oracle" ? `Oracle · ${unit}` : `Token · ${unit}`
              }
              settlement={
                view.assetType === "oracle" ? "BCH via oracle" : `Token · ${unit}`
              }
              supporterPkh={view.supporterPkh}
              supporteePkh={view.supporteePkh}
              servicePkh={view.servicePkh}
              category={view.stateCategory}
            />
            <PullHistory pulls={pullList} />
            <NotificationList notices={notices} />
          </div>

          <aside className="space-y-6">
            <Card className="p-5">
              <h2 className="text-title text-ink">
                {role === "supportee" ? "Subscription" : "Your subscription"}
              </h2>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-body-sm">
                <dt className="text-ink-muted">Escrow</dt>
                <dd className="text-right text-ink">
                  <Amount
                    minor={view.escrow}
                    unit={view.assetType === "oracle" ? "BCH" : unit}
                  />
                </dd>
                {isPaused ? (
                  <>
                    <dt className="text-ink-muted">Status</dt>
                    <dd className="text-right text-ink">
                      Paused — {view.arrears} period(s) in arrears
                    </dd>
                  </>
                ) : (
                  <>
                    <dt className="text-ink-muted">Coverage</dt>
                    <dd className="text-right text-ink">
                      {view.futurePeriods} period(s)
                    </dd>
                    <dt className="text-ink-muted">Next payment</dt>
                    <dd className="text-right text-ink">
                      {view.nextPaymentAt <= now
                        ? "Due now"
                        : relativeFromNow(view.nextPaymentAt, now)}
                    </dd>
                  </>
                )}
              </dl>

              <div className="mt-4 flex flex-wrap gap-2">
                <SubscriptionActions view={view} onChanged={onChanged} />
                {view.status !== "canceled" && (
                  <ScheduledCancelButton
                    view={view}
                    label={role === "supportee" ? "Cancel subscription" : "Cancel"}
                  />
                )}
                {wallet.session === null && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void wallet.authenticate()}
                  >
                    Sign in to act
                  </Button>
                )}
              </div>
              {role === "supporter" && isPaused && (
                <p className="mt-3 text-body-sm text-ink-muted">
                  Paused subscriptions resume only by reactivating; a top-up is
                  not offered while paused.
                </p>
              )}
              <p className="mt-3 text-body-sm text-ink-subtle">
                Cancel is scheduled for the period boundary
                {boundaryInLabel ? ` (${boundaryInLabel})` : ""} and can be
                revoked before then.
              </p>
            </Card>
          </aside>
        </div>
    </>
  );
}

export default function SubscriptionDetailView({
  stateCategory,
}: {
  stateCategory: string;
}) {
  const wallet = useWallet();
  const { data, loading, error, refetch } = useSubscription(stateCategory);
  const pulls = usePulls(stateCategory);

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-5xl px-6 py-8">
        {wallet.session === null ? (
          <EmptyState
            icon={<ArrowLeft className="h-8 w-8" />}
            title={wallet.connected ? "Sign in required" : "Connect a wallet"}
            description={
              wallet.authError ??
              "Connect your wallet and sign the challenge to view this subscription."
            }
            action={
              <Button
                onClick={() =>
                  wallet.connected ? void wallet.authenticate() : wallet.connect()
                }
              >
                {wallet.connected ? "Sign in" : "Connect wallet"}
              </Button>
            }
          />
        ) : loading ? (
          <p className="text-body-sm text-ink-muted" role="status">
            Loading subscription…
          </p>
        ) : error ? (
          <ConnectionBanner onRetry={() => void refetch()} />
        ) : data === null ? (
          <EmptyState
            title="Subscription not found"
            description="It may belong to another wallet, or the txserver has not discovered it yet."
          />
        ) : (
          <DetailBody
            view={data}
            pulls={pulls.data ?? []}
            onChanged={() => void refetch()}
          />
        )}
      </main>
    </>
  );
}
