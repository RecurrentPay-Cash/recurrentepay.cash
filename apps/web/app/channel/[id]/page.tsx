import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PackageOpen } from "lucide-react";
import Navbar from "@/components/navbar";
import ChannelHeader from "@/components/channel-header";
import PlanCard from "@/components/plan-card";
import EmptyState from "@/components/ui/empty-state";
import GatedContent from "@/components/gated-content";
import LinkifiedText from "@/components/linkified-text";
import SubscriptionCard from "@/components/subscription-card";
import PlanBenefits from "@/components/plan-benefits";
import SubscribeDialogButton from "@/components/subscribe-dialog-button";
import type { PlanSummary } from "@/components/subscribe-wizard";
import { getChannel, type ChannelPlan } from "@/lib/channels";

function toSummary(plan: ChannelPlan): PlanSummary {
  return {
    title: plan.title,
    description: plan.description,
    amountMinor: plan.amountMinor,
    unit: plan.unit,
    period: { value: plan.periodValue, unit: plan.periodUnit },
    mode: plan.mode,
    settlementNote: plan.settlementNote,
  };
}

export default async function ChannelPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ subscribed?: string; empty?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const channel = getChannel(id);
  if (!channel) notFound();

  // Demo switch; the real app derives this from the txserver.
  const subscribed = sp.subscribed === "1";
  const empty = sp.empty === "1";
  const visiblePlans = channel.plans.filter((plan) => plan.visible);
  const activePlan = visiblePlans.find((plan) => plan.id === "pro") ?? visiblePlans[0];
  const activeMessages = activePlan
    ? channel.messages[activePlan.id] ?? []
    : [];

  const balance =
    activePlan &&
    (activePlan.unit === "USD" || activePlan.unit === "XAU"
      ? {
          minor: "400000",
          unit: "BCH" as const,
          equivalent: {
            minor: (BigInt(activePlan.amountMinor) * 2n).toString(),
            unit: activePlan.unit,
          },
        }
      : {
          minor: (BigInt(activePlan.amountMinor) * 2n).toString(),
          unit: activePlan.unit,
        });

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-4xl px-6 py-8">
        <ChannelHeader
          title={channel.title}
          description={channel.description}
          cover={channel.cover}
        />

        <div className="mt-2 text-body-sm">
          <Link
            href={subscribed ? `/channel/${id}` : `/channel/${id}?subscribed=1`}
            className="text-link hover:underline"
          >
            Demo: {subscribed ? "view without an active sub" : "view with an active sub"}
          </Link>
        </div>
        <div className="mt-1 text-body-sm">
          <Link
            href={`/channel/${id}/manage`}
            className="text-link hover:underline"
          >
            Demo: supportee manage view
          </Link>
        </div>
        <div className="mt-1 text-body-sm">
          <Link href={`/channel/${id}?empty=1`} className="text-link hover:underline">
            Demo: empty channel
          </Link>
        </div>

        {subscribed && activePlan && balance ? (
          <div className="mt-8 grid gap-4">
            <SubscriptionCard
              role="supporter"
              title={activePlan.title}
              amountMinor={activePlan.amountMinor}
              unit={activePlan.unit}
              periodDays={activePlan.periodValue}
              status="active"
              nextPaymentLabel={`Next payment in ${Math.max(
                1,
                Math.round(activePlan.periodValue / 2),
              )} days`}
              settlementNote={activePlan.settlementNote}
              balance={balance}
              coveredPeriods={2}
              actions={
                <Link
                  href="/dashboard"
                  className="inline-flex h-9 items-center rounded-md border border-border bg-paper px-3 text-body-sm text-ink hover:bg-paper-muted"
                >
                  Manage
                </Link>
              }
            />
            <PlanBenefits
              title={`${activePlan.title} benefits`}
              benefits={activePlan.benefits}
            />
            <GatedContent unlocked>
              {activeMessages.length === 0 ? (
                <p className="text-ink-muted">
                  No members-only messages for this plan yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {activeMessages.map((message) => (
                    <div key={message.id}>
                      <p className="font-medium text-ink">{message.title}</p>
                      <p className="whitespace-pre-line">
                        <LinkifiedText text={message.body} />
                      </p>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-ink-muted">
                (Content gating is balance-based — it unlocks while the
                subscription is funded.)
              </p>
            </GatedContent>
          </div>
        ) : (
          <section className="mt-8">
            <h2 className="text-headline text-ink">Choose a plan</h2>
            {empty || visiblePlans.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  icon={<PackageOpen className="h-8 w-8" />}
                  title="No plans yet"
                  description="This channel hasn't published a plan. Check back soon — or manage the channel to add one."
                  action={
                    <Link
                      href={`/channel/${id}/manage`}
                      className="inline-flex h-10 items-center rounded-md bg-cyan-500 px-4 text-body font-medium text-on-accent transition-colors hover:bg-cyan-600"
                    >
                      Open manage view
                    </Link>
                  }
                />
              </div>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visiblePlans.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    action={
                      <SubscribeDialogButton
                        plan={toSummary(plan)}
                        label="Subscribe"
                      />
                    }
                  />
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </>
  );
}

export const metadata: Metadata = { title: "Channel" };