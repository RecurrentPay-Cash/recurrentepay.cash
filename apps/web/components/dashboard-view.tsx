"use client";

/**
 * Dashboard (client). Lists the authenticated wallet's subscriptions grouped by
 * the viewer's role, using the live txserver reads. Keeps the existing design
 * components; only the data source changes.
 *
 * The dashboard does not create subscriptions — that lives in the channel /
 * plan wizard. Actions that need a wallet signature (fund/withdraw/reactivate)
 * open the subscription detail, where the app builds → signs → broadcasts the tx
 * itself (no server `prepare` round-trip).
 */
import Link from "next/link";
import { Repeat, Users, Wallet } from "lucide-react";
import Tabs from "@/components/ui/tabs";
import EmptyState from "@/components/ui/empty-state";
import Button from "@/components/ui/button";
import Card from "@/components/ui/card";
import SubscriptionCard from "@/components/subscription-card";
import ScheduledCancelButton from "@/components/scheduled-cancel-button";
import DunningNotice from "@/components/dunning-notice";
import AutoCancelConnected from "@/components/auto-cancel-connected";
import FirstRunChecklist from "@/components/first-run-checklist";
import ConnectionBanner from "@/components/connection-banner";
import SubscriptionCardSkeleton from "@/components/skeletons/subscription-card-skeleton";
import WizardConnectButton from "@/components/wizard-connect-button";
import { useWallet } from "@/components/wallet-provider";
import { useSubscriptions } from "@/lib/use-subscriptions";
import { toCardModel } from "@/lib/subscriptions";
import type { SubscriptionView } from "@/lib/txserver";

const linkButton =
  "inline-flex h-9 items-center rounded-md border border-border bg-paper px-3 text-body-sm font-medium text-ink hover:bg-paper-muted";

function roleCards(
  views: SubscriptionView[],
  href: (view: SubscriptionView) => string,
) {
  const now = Math.floor(Date.now() / 1000);
  return views.map((view) => {
    const role = view.role === "supportee" ? "supportee" : "supporter";
    const model = toCardModel(view, now, role);
    return (
      <SubscriptionCard
        key={`${role}-${view.stateCategory}`}
        detailsHref={href(view)}
        role={model.role}
        title={model.title}
        subtitle={model.subtitle}
        amountMinor={model.amountMinor}
        unit={model.unit}
        periodDays={model.periodDays}
        status={model.status}
        nextPaymentLabel={model.nextPaymentLabel}
        pausedPeriods={model.pausedPeriods}
        settlementNote={model.settlementNote}
        balance={model.balance}
        coveredPeriods={model.coveredPeriods}
        actions={
          <>
            <Link
              href={href(view)}
              className={linkButton}
            >
              {role === "supporter" && view.status === "paused"
                ? "Reactivate"
                : "Manage"}
            </Link>
            {view.status !== "canceled" && (
              <ScheduledCancelButton view={view} />
            )}
          </>
        }
      />
    );
  });
}

function DataState({
  connected,
  authenticating,
  authError,
  authenticate,
  onConnect,
}: {
  connected: boolean;
  authenticating: boolean;
  authError: string | null;
  authenticate: () => Promise<unknown>;
  onConnect: () => void;
}) {
  if (!connected) {
    return (
      <EmptyState
        icon={<Wallet className="h-8 w-8" />}
        title="Connect a wallet"
        description="Connect a WizardConnect wallet to see the subscriptions you pay and receive."
        action={<WizardConnectButton />}
      />
    );
  }
  if (authenticating) {
    return (
      <p className="text-body-sm text-ink-muted" role="status">
        Signing in with your wallet…
      </p>
    );
  }
  return (
    <Card className="space-y-3 p-6">
      <h2 className="text-title text-ink">Sign in required</h2>
      <p className="text-body-sm text-ink-muted">
        {authError ??
          "Your wallet is connected. Sign the challenge to load your subscriptions."}
      </p>
      <div className="flex gap-2">
        <Button onClick={() => void authenticate()}>Sign in</Button>
        <Button variant="secondary" onClick={onConnect}>
          Reconnect
        </Button>
      </div>
    </Card>
  );
}

export default function DashboardView({
  defaultRole = "supporters",
  empty = false,
  offline = false,
}: {
  defaultRole?: string;
  empty?: boolean;
  offline?: boolean;
}) {
  const wallet = useWallet();
  const { data, loading, error, refetch } = useSubscriptions();

  const views = empty ? [] : (data ?? []);
  const supporters = views.filter((v) => v.role === "supporter");
  const supportees = views.filter((v) => v.role === "supportee");
  const both = [...supporters.slice(0, 1), ...supportees.slice(0, 1)];

  const detailHref = (view: SubscriptionView) =>
    `/subscriptions/${view.stateCategory}?role=${view.role}`;

  function panel(
    list: SubscriptionView[],
    emptyState: React.ReactNode,
  ) {
    if (!wallet.session) {
      return (
        <DataState
          connected={wallet.connected}
          authenticating={wallet.authenticating}
          authError={wallet.authError}
          authenticate={wallet.authenticate}
          onConnect={() => wallet.connect()}
        />
      );
    }
    if (loading) {
      return (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <SubscriptionCardSkeleton />
          <SubscriptionCardSkeleton />
          <SubscriptionCardSkeleton />
        </div>
      );
    }
    if (error) {
      return <ConnectionBanner onRetry={() => void refetch()} />;
    }
    if (list.length === 0) return emptyState;
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {roleCards(list, detailHref)}
      </div>
    );
  }

  return (
    <>
      {offline && (
        <div className="mt-6">
          <ConnectionBanner reason="txserver" />
        </div>
      )}
      <Tabs
        className="mt-8"
        defaultValue={defaultRole}
        items={[
          {
            id: "supporters",
            label: "Supporters",
            content: (
              <div className="space-y-4">
                {supporters.some((v) => v.status === "paused") && (
                  <DunningNotice
                    role="supporter"
                    title="A subscription is paused"
                    periods={Number(supporters.find((v) => v.status === "paused")?.arrears ?? 0)}
                    actions={
                      <Link
                        href={detailHref(
                          supporters.find((v) => v.status === "paused")!,
                        )}
                        className={linkButton}
                      >
                        Reactivate
                      </Link>
                    }
                  />
                )}
                {panel(
                  supporters,
                  <EmptyState
                    icon={<Wallet className="h-8 w-8" />}
                    title="No subscriptions yet"
                    description="Connect a WizardConnect wallet and subscribe to a plan to see it here."
                    action={
                      <Link href="/channel/1" className={linkButton}>
                        Browse plans
                      </Link>
                    }
                  />,
                )}
              </div>
            ),
          },
          {
            id: "supportees",
            label: "Supportees",
            content: (
              <div className="space-y-4">
                <AutoCancelConnected />
                {panel(
                  supportees,
                  <div className="space-y-4">
                    <FirstRunChecklist channelId="1" />
                    <EmptyState
                      icon={<Users className="h-8 w-8" />}
                      title="No subscribers yet"
                      description="Create a plan and share its link. Subscribers show up here once they fund an escrow."
                      action={
                        <Link href="/channel/1/manage" className={linkButton}>
                          Create a plan
                        </Link>
                      }
                    />
                  </div>,
                )}
              </div>
            ),
          },
          {
            id: "both",
            label: "Both",
            content: panel(
              both,
              <EmptyState
                icon={<Repeat className="h-8 w-8" />}
                title="Nothing here yet"
                description="As a supporter and a supportee, your subscriptions and subscribers both appear here."
                action={
                  <Link href="/channel/1" className={linkButton}>
                    Get started
                  </Link>
                }
              />,
            ),
          },
        ]}
      />
    </>
  );
}
