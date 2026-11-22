"use client";

/**
 * Content-gating demo. Access is decided by the txserver's derived state
 * (`escrow ≥ payable` → active/due). When a `sub` (state-NFT category) is
 * supplied and the wallet is signed in, the decision is live; the query `state`
 * keeps the static demo variants used by the design review.
 */
import Link from "next/link";
import { CheckCircle2, Lock } from "lucide-react";
import Navbar from "@/components/navbar";
import Card from "@/components/ui/card";
import GatedContent from "@/components/gated-content";
import GatingExplainer from "@/components/gating-explainer";
import LinkifiedText from "@/components/linkified-text";
import { cn } from "@/lib/cn";
import { getChannel, type ChannelPlan } from "@/lib/channels";
import { useWallet } from "@/components/wallet-provider";
import { useSubscription } from "@/lib/use-subscriptions";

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

export default function GatedView({
  channelId,
  planId,
  stateKey,
  subscriptionId,
}: {
  channelId: string;
  planId?: string;
  stateKey?: string;
  subscriptionId?: string;
}) {
  const channel = getChannel(channelId);
  if (channel === undefined) {
    return null;
  }

  const key: StateKey =
    stateKey !== undefined && stateKey in STATES ? (stateKey as StateKey) : "funded";
  const demo = STATES[key];

  const wallet = useWallet();
  const live = useSubscription(
    subscriptionId !== undefined && wallet.session !== null
      ? subscriptionId
      : undefined,
  );

  const plans: ChannelPlan[] = channel.plans;
  const fallbackPlan = plans.find((plan) => plan.id === "pro") ?? plans[0];
  const planKey =
    planId !== undefined && plans.some((plan) => plan.id === planId)
      ? planId
      : fallbackPlan?.id;
  const planMessages: ReadonlyArray<{ id: string; title: string; body: string }> =
    planKey ? channel.messages[planKey] ?? [] : [];

  const liveUnlocked =
    live.data !== null &&
    (live.data.status === "active" || live.data.status === "due");
  const usingLive = subscriptionId !== undefined && wallet.session !== null;
  const unlocked = usingLive ? liveUnlocked : demo.unlocked;
  const message = usingLive
    ? live.loading
      ? "Checking the subscription…"
      : live.error
        ? live.error
        : live.data === null
          ? "Subscription not found."
          : liveUnlocked
            ? `Escrow ${live.data.escrow} ≥ payable ${live.data.payable} — access granted.`
            : `Escrow ${live.data.escrow} < payable ${live.data.payable} — the subscription is paused.`
    : demo.message;
  const lockedMessage = usingLive
    ? "Locked — the supporter must reactivate to regain access."
    : demo.lockedMessage;
  const Icon = unlocked ? CheckCircle2 : Lock;

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-8">
        <Link
          href={`/channel/${channelId}/manage`}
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
              href={`/channel/${channelId}/gated?plan=${plan.id}&state=${key}`}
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

        {!usingLive && (
          <div className="mt-2 flex flex-wrap gap-2 text-body-sm">
            {ORDER.map((state) => (
              <Link
                key={state}
                href={`/channel/${channelId}/gated?plan=${planKey}&state=${state}`}
                className={cn(
                  "rounded-pill px-3 py-1",
                  key === state
                    ? "bg-cyan-500 text-on-accent"
                    : "border border-border bg-paper text-ink-muted hover:text-ink",
                )}
              >
                {STATES[state].label}
              </Link>
            ))}
          </div>
        )}

        <Card className="mt-6 flex gap-3 p-4">
          <Icon
            className={
              unlocked
                ? "mt-0.5 h-5 w-5 shrink-0 text-green-600 dark:text-green-300"
                : "mt-0.5 h-5 w-5 shrink-0 text-danger"
            }
          />
          <div>
            <p className="text-ink font-medium">
              {unlocked ? "Access granted" : "Access denied"}
            </p>
            <p className="text-body-sm text-ink-muted">{message}</p>
          </div>
        </Card>

        <div className="mt-4">
          <GatedContent
            unlocked={unlocked}
            lockedMessage={lockedMessage || undefined}
          >
            {planMessages.length === 0 ? (
              <p className="text-ink-muted">
                No members-only messages for this plan yet.
              </p>
            ) : (
              <div className="space-y-3">
                {planMessages.map((msg) => (
                  <div key={msg.id}>
                    <p className="font-medium text-ink">{msg.title}</p>
                    <p className="whitespace-pre-line">
                      <LinkifiedText text={msg.body} />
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
