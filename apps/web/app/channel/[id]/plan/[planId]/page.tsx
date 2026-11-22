import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Navbar from "@/components/navbar";
import ChannelHeader from "@/components/channel-header";
import PlanBenefits from "@/components/plan-benefits";
import SubscribeWizard from "@/components/subscribe-wizard";
import type { PlanSummary } from "@/components/subscribe-wizard";
import { getChannel } from "@/lib/channels";

export default async function PlanLinkPage({
  params,
}: {
  params: Promise<{ id: string; planId: string }>;
}) {
  const { id, planId } = await params;
  const channel = getChannel(id);
  if (!channel) notFound();

  const plan = channel.plans.find((item) => item.id === planId && item.visible);

  if (!plan) {
    return (
      <>
        <Navbar />
        <main className="mx-auto max-w-3xl px-6 py-16 text-center">
          <h1 className="text-display text-ink">Plan not found</h1>
          <p className="mt-2 text-body text-ink-muted">
            This plan link is invalid, or the plan is hidden.
          </p>
          <Link
            href={`/channel/${id}`}
            className="mt-4 inline-block text-link hover:underline"
          >
            View the channel
          </Link>
        </main>
      </>
    );
  }

  const summary: PlanSummary = {
    title: plan.title,
    description: plan.description,
    amountMinor: plan.amountMinor,
    unit: plan.unit,
    period: { value: plan.periodValue, unit: plan.periodUnit },
    mode: plan.mode,
    settlementNote: plan.settlementNote,
  };

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-8">
        <Link
          href={`/channel/${id}`}
          className="text-body-sm text-link hover:underline"
        >
          ← Back to channel
        </Link>

        <div className="mt-4">
          <ChannelHeader
            title={channel.title}
            description={channel.description}
            cover={channel.cover}
          />
        </div>

        <div className="mt-6">
          <h2 className="text-headline text-ink">Subscribe to {plan.title}</h2>
          <p className="mt-1 text-body-sm text-ink-muted">
            You were sent this plan link — the terms are pre-filled. Connect a
            wallet if needed, preview, and subscribe.
          </p>

          <div className="mt-4 space-y-4">
            <PlanBenefits
              title={`${plan.title} benefits`}
              benefits={plan.benefits}
            />
            <SubscribeWizard plan={summary} />
          </div>
        </div>
      </main>
    </>
  );
}

export const metadata: Metadata = { title: "Subscribe" };