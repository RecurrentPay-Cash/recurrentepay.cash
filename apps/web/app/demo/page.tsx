import type { Metadata } from "next";
import DemoNavbar from "@/components/demo-navbar";
import Tabs from "@/components/ui/tabs";
import PlanWizard from "@/components/plan-wizard";
import SubscribeWizard from "@/components/subscribe-wizard";
import ConsentDemo from "@/components/consent-demo";
import type { PlanSummary } from "@/components/subscribe-wizard";

const demoPlan: PlanSummary = {
  title: "Demo · 10-min plan",
  description: "Watch an automatic pull in 10 minutes.",
  amountMinor: "50", // 0.50 PUSD (2 decimals)
  unit: "PUSD",
  period: { value: 10, unit: "minutes" },
  mode: "A",
};

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; tab?: string }>;
}) {
  const params = await searchParams;
  const connected = params.connected === "1";
  const tab =
    params.tab === "plan"
      ? "plan"
      : params.tab === "consent"
        ? "consent"
        : "subscribe";

  return (
    <>
      <DemoNavbar />
      <main className="mx-auto max-w-3xl px-6 py-10">
        <div className="mb-6">
          <span className="rounded-pill bg-cyan-50 px-2 py-0.5 text-label uppercase text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-200">
            Demo
          </span>
          <h1 className="mt-2 text-display text-ink">Try the demo</h1>
          <p className="mt-1 max-w-xl text-body text-ink-muted">
            Supportees create an off-chain plan (no wallet, no signing). Supporters
            subscribe to it, connect a wallet if needed, preview and sign. For
            terms changes, the supportee proposes and the supporter accepts or
            rejects.
          </p>
          <p className="mt-1 max-w-xl text-body-sm text-ink-subtle">
            Minutes and hours are unlocked here so judges can watch a pull quickly.
            Pick a network above; on chipnet/testnet use faucet funds.
          </p>
        </div>

        <Tabs
          defaultValue={tab}
          items={[
            {
              id: "subscribe",
              label: "Supporter · subscribe",
              content: <SubscribeWizard plan={demoPlan} initiallyConnected={connected} />,
            },
            {
              id: "plan",
              label: "Supportee · create plan",
              content: <PlanWizard periodUnits={["minutes", "hours", "days"]} />,
            },
            {
              id: "consent",
              label: "Mutual consent",
              content: <ConsentDemo />,
            },
          ]}
        />
      </main>
    </>
  );
}

export const metadata: Metadata = { title: "Demo" };
