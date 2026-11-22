"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "./ui/button";
import Card from "./ui/card";
import Amount from "./ui/amount";
import WizardConnect from "./wizard-connect";
import { cn } from "@/lib/cn";
import { PeriodUnit, humanizePeriod } from "@/lib/period";
import { UnitKey } from "@/lib/units";

export interface PlanSummary {
  title: string;
  description?: string;
  amountMinor: string;
  unit: UnitKey;
  period: { value: number; unit: PeriodUnit };
  mode: "A" | "B";
  settlementNote?: string;
}

type Step = "wallet" | "preview";

/**
 * Supporter subscription flow. The supporter does NOT choose asset/mode/amount —
 * those come from the plan. If the wallet is already connected, the wallet step is
 * skipped. On success it goes straight to the dashboard.
 */
export default function SubscribeWizard({
  plan,
  initiallyConnected = false,
}: {
  plan: PlanSummary;
  initiallyConnected?: boolean;
}) {
  const router = useRouter();
  const [connected, setConnected] = useState(initiallyConnected);
  const [step, setStep] = useState<Step>(
    initiallyConnected ? "preview" : "wallet",
  );
  const [signing, setSigning] = useState(false);

  const showWallet = !connected;

  function subscribe() {
    setSigning(true);
    // Demo only: a real app waits for the WizardConnect signature callback.
    setTimeout(() => router.push("/dashboard"), 1200);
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
          const active = s.id === step;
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

      {step === "wallet" && (
        <Card className="flex flex-col items-center gap-4 p-6 text-center">
          <div>
            <h3 className="text-title text-ink">Connect your wallet</h3>
            <p className="mt-1 text-body-sm text-ink-muted">
              You only need this to sign the subscription.
            </p>
          </div>
          <WizardConnect
            onConnected={() => {
              setConnected(true);
              setStep("preview");
            }}
          />
        </Card>
      )}

      {step === "preview" && (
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

          <div className="rounded-lg border border-border bg-paper-muted p-4 text-body-sm">
            <p className="font-medium text-ink">
              Two transactions, both signed by your wallet
            </p>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-ink-muted">
              <li>Create the subscription — mint the state NFT and co-create the escrow.</li>
              <li>Fund the first period into the escrow.</li>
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