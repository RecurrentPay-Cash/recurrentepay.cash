import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Lock } from "lucide-react";
import Navbar from "@/components/navbar";
import Card from "@/components/ui/card";
import GatedContent from "@/components/gated-content";
import GatingExplainer from "@/components/gating-explainer";
import LinkifiedText from "@/components/linkified-text";
import { cn } from "@/lib/cn";
import { getChannel } from "@/lib/channels";

const STATES = {
  funded: {
    label: "Funded",
    unlocked: true,
    message: "Escrow ≥ payable — access granted.",
    lockedMessage: "",
  },
  late: {
    label: "Late txserver",
    unlocked: true,
    message:
      "The txserver is one settlement behind, but the balance covers the elapsed periods — access stays granted.",
    lockedMessage: "",
  },
  lapsed: {
    label: "Lapsed",
    unlocked: false,
    message: "Escrow < payable — the subscription is paused.",
    lockedMessage: "Locked — the supporter must reactivate to regain access.",
  },
  partial: {
    label: "Partial funding",
    unlocked: false,
    message: "Partial funding covers only part of the arrears.",
    lockedMessage:
      "Locked — a partial payment never forgives the remaining arrears.",
  },
  stray: {
    label: "Stray send",
    unlocked: false,
    message: "A stray send isn't part of the co-created escrow.",
    lockedMessage: "Locked — only the co-created escrow counts.",
  },
} as const;

type StateKey = keyof typeof STATES;
const ORDER: StateKey[] = ["funded", "late", "lapsed", "partial", "stray"];

export default async function GatedContentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ state?: string; plan?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const channel = getChannel(id);
  if (!channel) notFound();

  const key: StateKey =
    sp.state && sp.state in STATES ? (sp.state as StateKey) : "funded";
  const state = STATES[key];

  const plans = channel.plans;
  const fallbackPlan = plans.find((plan) => plan.id === "pro") ?? plans[0];
  const planKey =
    sp.plan && plans.some((plan) => plan.id === sp.plan)
      ? sp.plan
      : fallbackPlan?.id;
  const planMessages: ReadonlyArray<{ id: string; title: string; body: string }> =
    planKey ? channel.messages[planKey] ?? [] : [];
  const Icon = state.unlocked ? CheckCircle2 : Lock;

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-8">
        <Link
          href={`/channel/${id}/manage`}
          className="text-body-sm text-link hover:underline"
        >
          ← Manage channel
        </Link>

        <header className="mt-3">
          <p className="text-label uppercase text-ink-subtle">
            Supportee · content gating
          </p>
          <h1 className="mt-1 text-display text-ink">Members-only content</h1>
          <p className="mt-1 text-body text-ink-muted">
            Access is granted by funding —{" "}
            <code className="font-mono">escrow ≥ payable</code> — never by the
            clock or a receipt.
          </p>
        </header>

        <div className="mt-4 flex flex-wrap gap-2 text-body-sm">
          {plans.map((plan) => (
            <Link
              key={plan.id}
              href={`/channel/${id}/gated?plan=${plan.id}&state=${key}`}
              className={cn(
                "rounded-pill px-3 py-1",
                planKey === plan.id
                  ? "bg-cyan-500 text-on-accent"
                  : "border border-border bg-paper text-ink-muted hover:text-ink",
              )}
            >
              {plan.title}
            </Link>
          ))}
        </div>

        <div className="mt-2 flex flex-wrap gap-2 text-body-sm">
          {ORDER.map((stateKey) => (
            <Link
              key={stateKey}
              href={`/channel/${id}/gated?plan=${planKey}&state=${stateKey}`}
              className={cn(
                "rounded-pill px-3 py-1",
                key === stateKey
                  ? "bg-cyan-500 text-on-accent"
                  : "border border-border bg-paper text-ink-muted hover:text-ink",
              )}
            >
              {STATES[stateKey].label}
            </Link>
          ))}
        </div>

        <Card className="mt-6 flex gap-3 p-4">
          <Icon
            className={
              state.unlocked
                ? "mt-0.5 h-5 w-5 shrink-0 text-green-600 dark:text-green-300"
                : "mt-0.5 h-5 w-5 shrink-0 text-danger"
            }
          />
          <div>
            <p className="text-ink font-medium">
              {state.unlocked ? "Access granted" : "Access denied"}
            </p>
            <p className="text-body-sm text-ink-muted">{state.message}</p>
          </div>
        </Card>

        <div className="mt-4">
          <GatedContent
            unlocked={state.unlocked}
            lockedMessage={state.lockedMessage || undefined}
          >
            {planMessages.length === 0 ? (
              <p className="text-ink-muted">
                No members-only messages for this plan yet.
              </p>
            ) : (
              <div className="space-y-3">
                {planMessages.map((message) => (
                  <div key={message.id}>
                    <p className="font-medium text-ink">{message.title}</p>
                    <p className="whitespace-pre-line">
                      <LinkifiedText text={message.body} />
                    </p>
                  </div>
                ))}
              </div>
            )}
          </GatedContent>
        </div>

        <div className="mt-6">
          <GatingExplainer />
        </div>
      </main>
    </>
  );
}

export const metadata: Metadata = { title: "Content gating" };
