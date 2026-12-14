"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "./ui/button";
import Card from "./ui/card";
import Amount from "./ui/amount";
import WizardConnect from "./wizard-connect";
import { cn } from "@/lib/cn";
import { PeriodUnit, humanizePeriod, periodToSeconds } from "@/lib/period";
import { UnitKey } from "@/lib/units";
import { useWallet } from "./wallet-provider";
import { useToast } from "./ui/toast";
import { createSubscriptionFlow } from "@/lib/creation-flow";
import { electrumChain } from "@/lib/electrum";
import { txserver } from "@/lib/txserver";
import { webConfig } from "@/lib/config";

export interface PlanSummary {
  title: string;
  description?: string;
  amountMinor: string;
  unit: UnitKey;
  period: { value: number; unit: PeriodUnit };
  mode: "A" | "B";
  settlementNote?: string;
  /** Token category of the plan's asset (token subs only). */
  fundsCategory?: string;
  /** The supportee's pkh (channel payout address). */
  supporteePkh?: string;
  /** The platform service pkh. */
  servicePkh?: string;
  /** The txserver plan id (written as the plan → sub link). */
  planId?: number;
}

type Step = "wallet" | "preview";

/**
 * Supporter subscription flow. The supporter does NOT choose asset/mode/amount —
 * those come from the plan. If the wallet is already connected, the wallet step is
 * skipped. On success it goes straight to the dashboard.
 */
export default function SubscribeWizard({
  plan,
}: {
  plan: PlanSummary;
  /** Kept for design-preview callers; the wallet context is authoritative. */
  initiallyConnected?: boolean;
}) {
  const router = useRouter();
  const wallet = useWallet();
  const toast = useToast();
  const [step, setStep] = useState<Step>(
    wallet.connected ? "preview" : "wallet",
  );
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showWallet = !wallet.connected;
  const effectiveStep = showWallet && step === "preview" ? "wallet" : step;

  async function subscribe() {
    setError(null);
    const { fundsCategory, supporteePkh, servicePkh } = plan;
    const missing: string[] = [];
    if (fundsCategory === undefined) missing.push("token category");
    if (supporteePkh === undefined) missing.push("supportee address");
    if (servicePkh === undefined) missing.push("service address");
    if (
      missing.length > 0 ||
      fundsCategory === undefined ||
      supporteePkh === undefined ||
      servicePkh === undefined
    ) {
      setError(
        `This plan is missing on-chain terms (${missing.join(", ")}). The channel data is not fully wired yet.`,
      );
      return;
    }
    setSigning(true);
    try {
      const result = await createSubscriptionFlow(
        {
          walletUtxos: () => wallet.walletUtxos(),
          addresses: wallet.addresses,
          network: webConfig.network,
          // Build → wallet-sign → broadcast over our Electrum WebSocket.
          signAndBroadcast: async (request) => {
            const signedHex = await wallet.signTransaction(request);
            const txid = await electrumChain().broadcast(signedHex);
            return { signedHex, txid };
          },
          discover: (body) => txserver.discoverSubscription(body),
          link: (stateCategory, planId) =>
            txserver.linkSubscription(stateCategory, planId),
          now: Math.floor(Date.now() / 1000),
        },
        {
          supporterPkh: wallet.pkh ?? "",
          supporteePkh,
          servicePkh,
          amount: BigInt(plan.amountMinor),
          period: periodToSeconds(plan.period.value, plan.period.unit),
          mode: plan.mode === "A" ? 0 : 1,
          fundsCategory,
          planId: plan.planId,
        },
      );
      toast("Subscription created");
      router.push(`/subscriptions/${result.stateCategory}?role=supporter`);
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Could not create the subscription.";
      setError(message);
      toast(message, "error");
    } finally {
      setSigning(false);
    }
  }

  return (
    <div className="space-y-6">
      <ol className="flex flex-wrap items-center gap-2">
        {(showWallet
          ? [
              { id: "wallet", label: "Wallet" },
              { id: "preview", label: "Preview" },
            ]
          : [{ id: "preview", label: "Preview" }]
        ).map((s, i) => {
          const active = s.id === effectiveStep;
          return (
            <li key={s.id}>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-label",
                  active ? "bg-cyan-500 text-on-accent" : "text-ink-subtle",
                )}
              >
                <span className="font-semibold">{i + 1}</span>
                {s.label}
              </span>
            </li>
          );
        })}
      </ol>

      {effectiveStep === "wallet" && (
        <Card className="flex flex-col items-center gap-4 p-6 text-center">
          <div>
            <h3 className="text-title text-ink">Connect your wallet</h3>
            <p className="mt-1 text-body-sm text-ink-muted">
              You only need this to sign the subscription.
            </p>
          </div>
          <WizardConnect onConnected={() => setStep("preview")} />
        </Card>
      )}

      {effectiveStep === "preview" && (
        <Card className="space-y-4 p-6">
          <h3 className="text-title text-ink">Preview</h3>

          <div>
            <p className="text-body font-medium text-ink">{plan.title}</p>
            {plan.description && (
              <p className="text-body-sm text-ink-muted">{plan.description}</p>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-body-sm">
            <dt className="text-ink-muted">Denomination</dt>
            <dd className="text-right text-ink">
              {plan.unit === "USD" || plan.unit === "XAU"
                ? `Oracle · ${plan.unit} (settled in BCH)`
                : `Token · ${plan.unit}`}
            </dd>
            <dt className="text-ink-muted">Amount</dt>
            <dd className="text-right text-ink">
              <Amount minor={plan.amountMinor} unit={plan.unit} /> /{" "}
              {humanizePeriod(plan.period.value, plan.period.unit)}
            </dd>
            <dt className="text-ink-muted">Mode</dt>
            <dd className="text-right text-ink">
              {plan.mode === "A" ? "A · pay-then-use" : "B · lock-then-use"}
            </dd>
            <dt className="text-ink-muted">First payment</dt>
            <dd className="text-right text-ink">
              <Amount minor={plan.amountMinor} unit={plan.unit} /> escrowed
            </dd>
          </dl>

          {plan.settlementNote && (
            <p className="text-body-sm text-ink-subtle">{plan.settlementNote}</p>
          )}

          {error && (
            <p className="rounded-md border border-danger/30 bg-paper p-3 text-body-sm text-danger">
              {error}
            </p>
          )}

          <div className="rounded-lg border border-border bg-paper-muted p-4 text-body-sm">
            <p className="font-medium text-ink">
              Two transactions, both signed by your wallet
            </p>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-ink-muted">
              <li>Post the carrier that seeds the subscription&apos;s category.</li>
              <li>Create the subscription — mint the state NFT and co-create the escrow.</li>
            </ol>
          </div>

          <div className="flex justify-end">
            {signing ? (
              <Button loading disabled>
                Awaiting wallet signature…
              </Button>
            ) : (
              <Button onClick={subscribe}>Subscribe</Button>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}