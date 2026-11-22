import type { Metadata } from "next";
import Navbar from "@/components/navbar";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Users } from "lucide-react";
import ChannelManageHeader from "@/components/channel-manage-header";
import AutoCancelCard from "@/components/auto-cancel-card";
import PlanManager from "@/components/plan-manager";
import SubscriptionCard from "@/components/subscription-card";
import CancelDialogButton from "@/components/cancel-dialog-button";
import Card from "@/components/ui/card";
import EmptyState from "@/components/ui/empty-state";
import ShareLink from "@/components/share-link";
import { getChannel } from "@/lib/channels";

const subscriptions = [
  <SubscriptionCard
    key="m1"
    role="supportee"
    title="Pro plan"
    subtitle="Supporter: alice"
    amountMinor={1000}
    unit="USD"
    periodDays={30}
    status="active"
    nextPaymentLabel="Next payment in 3 days"
    settlementNote="Settled in BCH via oracle"
    balance={{
      minor: "300000",
      unit: "BCH",
      equivalent: { minor: "3000", unit: "USD" },
    }}
    coveredPeriods={3}
    actions={
      <CancelDialogButton
        role="supportee"
        title="Pro plan"
        amountMinor={1000}
        unit="USD"
        periodDays={30}
        boundaryLabel="Mar 3, 2026"
        boundaryInLabel="in 3 days"
        refund={{ minor: 200000, unit: "BCH", equivalent: { minor: 500, unit: "USD" } }}
      />
    }
  />,
  <SubscriptionCard
    key="m2"
    role="supportee"
    title="Pro plan"
    subtitle="Supporter: bob"
    amountMinor={1000}
    unit="USD"
    periodDays={30}
    status="paused"
    pausedPeriods={2}
    settlementNote="Settled in BCH via oracle"
    balance={{
      minor: "200000",
      unit: "BCH",
      equivalent: { minor: "2000", unit: "USD" },
    }}
    actions={
      <CancelDialogButton
        role="supportee"
        title="Pro plan"
        amountMinor={1000}
        unit="USD"
        periodDays={30}
        boundaryLabel="Feb 28, 2026"
        boundaryInLabel="in 9 days"
        refund={{ minor: 180000, unit: "BCH", equivalent: { minor: 450, unit: "USD" } }}
      />
    }
  />,
  <SubscriptionCard
    key="m3"
    role="supportee"
    title="Gold plan"
    subtitle="Supporter: carol"
    amountMinor={5000}
    unit="XAU"
    periodDays={30}
    status="active"
    nextPaymentLabel="Next payment in 21 days"
    settlementNote="Settled in BCH via oracle"
    balance={{
      minor: "234567",
      unit: "BCH",
      equivalent: { minor: "5000", unit: "XAU" },
    }}
    coveredPeriods={1}
    actions={
      <CancelDialogButton
        role="supportee"
        title="Gold plan"
        amountMinor={5000}
        unit="XAU"
        periodDays={30}
        boundaryLabel="Mar 12, 2026"
        boundaryInLabel="in 21 days"
        refund={{ minor: 234567, unit: "BCH", equivalent: { minor: 5000, unit: "XAU" } }}
      />
    }
  />,
];

export default async function ManageChannelPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ empty?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const channel = getChannel(id);
  if (!channel) notFound();

  const empty = sp.empty === "1";
  // Only the Alice demo channel has sample subscribers; a freshly published
  // channel starts with none.
  const showSubscribers = channel.id === "2" && !empty;

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-5xl space-y-8 px-6 py-8">
        <ChannelManageHeader
          initialTitle={channel.title}
          initialDescription={channel.description}
          initialCover={channel.cover}
        />

        <div className="text-body-sm">
          <Link
            href={empty ? `/channel/${id}/manage` : `/channel/${id}/manage?empty=1`}
            className="text-link hover:underline"
          >
            Demo: {empty ? "view with plans & subscribers" : "view empty channel"}
          </Link>
        </div>

        <Card className="p-5">
          <h2 className="text-title text-ink">Share channel</h2>
          <p className="mt-1 text-body-sm text-ink-muted">
            One link to your channel page and its visible plans.
          </p>
          <div className="mt-3">
            <ShareLink url={`/channel/${id}`} label="Copy channel link" />
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-title text-ink">Content gating</h2>
              <p className="mt-1 text-body-sm text-ink-muted">
                Members-only posts unlock while a subscription is funded.
              </p>
            </div>
            <Link
              href={`/channel/${id}/gated`}
              className="inline-flex h-9 items-center rounded-md border border-border bg-paper px-3 text-body-sm text-ink hover:bg-paper-muted"
            >
              Open gating demo
            </Link>
          </div>
        </Card>

        <AutoCancelCard defaultOn threshold={3} />

        <PlanManager
          initialPlans={empty ? [] : channel.plans}
          initialMessages={empty ? {} : channel.messages}
          channelId={id}
        />

        <section>
          <h2 className="text-headline text-ink">Subscriptions</h2>
          <p className="mt-1 text-body-sm text-ink-muted">
            One card per subscriber. Cancel a single subscription here;
            auto-cancel is the channel setting above.
          </p>
          {showSubscribers ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {subscriptions}
            </div>
          ) : (
            <div className="mt-4">
              <EmptyState
                icon={<Users className="h-8 w-8" />}
                title="No subscribers yet"
                description="Share a plan link. A subscriber appears here once they fund an escrow."
                action={
                  <Link
                    href={`/channel/${id}`}
                    className="inline-flex h-10 items-center rounded-md bg-cyan-500 px-4 text-body font-medium text-on-accent transition-colors hover:bg-cyan-600"
                  >
                    View channel
                  </Link>
                }
              />
            </div>
          )}
        </section>
      </main>
    </>
  );
}

export const metadata: Metadata = { title: "Manage channel" };