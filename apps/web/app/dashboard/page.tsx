import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/navbar";
import Tabs from "@/components/ui/tabs";
import SubscriptionCard from "@/components/subscription-card";
import CancelDialogButton from "@/components/cancel-dialog-button";
import ReactivateDialogButton from "@/components/reactivate-dialog-button";
import WithdrawDialogButton from "@/components/withdraw-dialog-button";
import FundDialogButton from "@/components/fund-dialog-button";
import DunningNotice from "@/components/dunning-notice";
import AutoCancelCard from "@/components/auto-cancel-card";
import ConnectionBanner from "@/components/connection-banner";
import EmptyState from "@/components/ui/empty-state";
import FirstRunChecklist from "@/components/first-run-checklist";
import Button from "@/components/ui/button";
import { Repeat, Users, Wallet } from "lucide-react";

const ORACLE_NOTE = "Settled in BCH via oracle";

const emptyAction =
  "inline-flex h-10 items-center rounded-md bg-cyan-500 px-4 text-body font-medium text-on-accent transition-colors hover:bg-cyan-600";

const supporters = [
  // Oracle subscription, USD-denominated (settles in BCH), over-funded
  <SubscriptionCard
    key="s1"
    detailsHref="/subscriptions/sub_9f?role=supporter"
    role="supporter"
    title="Pro plan"
    amountMinor={1000}
    unit="USD"
    periodDays={30}
    status="active"
    nextPaymentLabel="Next payment in 12 days"
    settlementNote={ORACLE_NOTE}
    balance={{
      minor: "400000",
      unit: "BCH",
      equivalent: { minor: "4000", unit: "USD" },
    }}
    coveredPeriods={4}
    actions={
      <>
        <FundDialogButton
          title="Pro plan"
          amountMinor="1000"
          unit="USD"
          periodLabel="30 days"
          settleUnit="BCH"
          settlementPerPeriodMinor="200000"
          currentCoverage={4}
          currentBalance={{
            minor: "400000",
            unit: "BCH",
            equivalent: { minor: "4000", unit: "USD" },
          }}
          straysAbsorbed={{
            minor: "50000",
            unit: "BCH",
            equivalent: { minor: "500", unit: "USD" },
          }}
        />
        <WithdrawDialogButton
          title="Pro plan"
          amountMinor="1000"
          unit="USD"
          periodLabel="30 days"
          elapsedPeriods={2}
          reclaimable={{
            minor: "200000",
            unit: "BCH",
            equivalent: { minor: "2000", unit: "USD" },
          }}
        />
        <CancelDialogButton
          role="supporter"
          title="Pro plan"
          amountMinor={1000}
          unit="USD"
          periodDays={30}
          boundaryLabel="Mar 3, 2026"
          boundaryInLabel="in 12 days"
          refund={{ minor: 123456, unit: "BCH", equivalent: { minor: 300, unit: "USD" } }}
        />
      </>
    }
  />,
  // Token subscription (displayed in the token unit), paused
  <SubscriptionCard
    key="s2"
    detailsHref="/subscriptions/sub_9f?role=supporter"
    role="supporter"
    title="Creator tier"
    amountMinor={1250}
    unit="PUSD"
    periodDays={30}
    status="paused"
    pausedPeriods={2}
    balance={{ minor: "1500", unit: "PUSD" }}
    coveredPeriods={1}
    actions={
      <>
        <ReactivateDialogButton
          title="Creator tier"
          amountMinor="1250"
          unit="PUSD"
          periodLabel="30 days"
          pausedPeriods={2}
          payout={{ minor: "1500", unit: "PUSD" }}
          freshPeriodMinor="1250"
          fee={{ minor: "12", unit: "PUSD" }}
        />
        <CancelDialogButton
          role="supporter"
          title="Creator tier"
          amountMinor={1250}
          unit="PUSD"
          periodDays={30}
          boundaryLabel="Feb 28, 2026"
          boundaryInLabel="in 9 days"
          refund={{ minor: 1500, unit: "PUSD" }}
        />
      </>
    }
  />,
  // Oracle subscription, USD-denominated, paused with arrears
  <SubscriptionCard
    key="s3"
    detailsHref="/subscriptions/sub_9f?role=supporter"
    role="supporter"
    title="Weekly newsletter"
    amountMinor={500}
    unit="USD"
    periodDays={7}
    status="paused"
    pausedPeriods={3}
    settlementNote={ORACLE_NOTE}
    balance={{
      minor: "45000",
      unit: "BCH",
      equivalent: { minor: "500", unit: "USD" },
    }}
    coveredPeriods={1}
    actions={
      <>
        <ReactivateDialogButton
          title="Weekly newsletter"
          amountMinor="500"
          unit="USD"
          periodLabel="7 days"
          pausedPeriods={3}
          payout={{
            minor: "45000",
            unit: "BCH",
            equivalent: { minor: "500", unit: "USD" },
          }}
          freshPeriodMinor="500"
          settleUnit="BCH"
          settlementPerPeriodMinor="45000"
          feeNote="1% per payment (min 1 unit), charged in BCH"
        />
        <CancelDialogButton
          role="supporter"
          title="Weekly newsletter"
          amountMinor={500}
          unit="USD"
          periodDays={7}
          boundaryLabel="Feb 27, 2026"
          boundaryInLabel="in 6 days"
          refund={{ minor: 45000, unit: "BCH" }}
        />
      </>
    }
  />,
  // Oracle subscription, gold-denominated
  <SubscriptionCard
    key="s4"
    detailsHref="/subscriptions/sub_9f?role=supporter"
    role="supporter"
    title="Gold plan"
    amountMinor={5000}
    unit="XAU"
    periodDays={30}
    status="active"
    nextPaymentLabel="Next payment in 21 days"
    settlementNote={ORACLE_NOTE}
    balance={{
      minor: "234567",
      unit: "BCH",
      equivalent: { minor: "5000", unit: "XAU" },
    }}
    coveredPeriods={1}
    actions={
      <>
        <FundDialogButton
          title="Gold plan"
          amountMinor="5000"
          unit="XAU"
          periodLabel="30 days"
          settleUnit="BCH"
          settlementPerPeriodMinor="234567"
          currentCoverage={1}
          currentBalance={{
            minor: "234567",
            unit: "BCH",
            equivalent: { minor: "5000", unit: "XAU" },
          }}
        />
        <CancelDialogButton
          role="supporter"
          title="Gold plan"
          amountMinor={5000}
          unit="XAU"
          periodDays={30}
          boundaryLabel="Mar 12, 2026"
          boundaryInLabel="in 21 days"
          refund={{ minor: 234567, unit: "BCH", equivalent: { minor: 5000, unit: "XAU" } }}
        />
      </>
    }
  />,
];

const supportees = [
  <SubscriptionCard
    key="e1"
    detailsHref="/subscriptions/sub_9f?role=supportee"
    role="supportee"
    title="Pro plan"
    subtitle="Supporter: alice"
    amountMinor={1000}
    unit="USD"
    periodDays={30}
    status="active"
    nextPaymentLabel="Next payment in 3 days"
    settlementNote={ORACLE_NOTE}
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
    key="e2"
    detailsHref="/subscriptions/sub_9f?role=supportee"
    role="supportee"
    title="Pro plan"
    subtitle="Supporter: bob"
    amountMinor={1000}
    unit="USD"
    periodDays={30}
    status="paused"
    pausedPeriods={2}
    settlementNote={ORACLE_NOTE}
    balance={{
      minor: "200000",
      unit: "BCH",
      equivalent: { minor: "2000", unit: "USD" },
    }}
    coveredPeriods={2}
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
    key="e3"
    detailsHref="/subscriptions/sub_9f?role=supportee"
    role="supportee"
    title="Gold plan"
    subtitle="Supporter: carol"
    amountMinor={5000}
    unit="XAU"
    periodDays={30}
    status="active"
    nextPaymentLabel="Next payment in 21 days"
    settlementNote={ORACLE_NOTE}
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
  <SubscriptionCard
    key="e4"
    detailsHref="/subscriptions/sub_9f?role=supportee"
    role="supportee"
    title="Creator tier"
    subtitle="Supporter: dave"
    amountMinor={1250}
    unit="PUSD"
    periodDays={30}
    status="active"
    nextPaymentLabel="Next payment in 8 days"
    balance={{ minor: "2500", unit: "PUSD" }}
    coveredPeriods={2}
    actions={
      <CancelDialogButton
        role="supportee"
        title="Creator tier"
        amountMinor={1250}
        unit="PUSD"
        periodDays={30}
        boundaryLabel="Feb 27, 2026"
        boundaryInLabel="in 8 days"
        refund={{ minor: 2000, unit: "PUSD" }}
      />
    }
  />,
];

const both = [...supporters.slice(0, 1), ...supportees.slice(0, 1)];

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; offline?: string; empty?: string }>;
}) {
  const params = await searchParams;
  const role =
    params.role === "supportees" || params.role === "both"
      ? params.role
      : "supporters";
  const offline = params.offline === "1";
  const empty = params.empty === "1";

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-display text-ink">Dashboard</h1>
            <p className="mt-1 text-body text-ink-muted">
              Subscriptions you pay and subscriptions you receive, grouped by role.
            </p>
          </div>
        </div>

        {offline && (
          <div className="mt-6">
            <ConnectionBanner reason="txserver" />
          </div>
        )}

        <Tabs
          className="mt-8"
          defaultValue={role}
          items={[
            {
              id: "supporters",
              label: "Supporters",
              content: empty ? (
                <EmptyState
                  icon={<Wallet className="h-8 w-8" />}
                  title="No subscriptions yet"
                  description="Connect a WizardConnect wallet and subscribe to a plan to see it here."
                  action={
                    <Link href="/channel/1" className={emptyAction}>
                      Browse plans
                    </Link>
                  }
                />
              ) : (
                <div className="space-y-4">
                  <DunningNotice
                    role="supporter"
                    title="Weekly newsletter"
                    periods={3}
                    shortfall={{
                      minor: "15000",
                      unit: "BCH",
                      equivalent: { minor: "166", unit: "USD" },
                    }}
                    actions={
                      <ReactivateDialogButton
                        title="Weekly newsletter"
                        amountMinor="500"
                        unit="USD"
                        periodLabel="7 days"
                        pausedPeriods={3}
                        payout={{
                          minor: "45000",
                          unit: "BCH",
                          equivalent: { minor: "500", unit: "USD" },
                        }}
                        freshPeriodMinor="500"
                        settleUnit="BCH"
                        settlementPerPeriodMinor="45000"
                        feeNote="1% per payment (min 1 unit), charged in BCH"
                      />
                    }
                  />
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {supporters}
                  </div>
                </div>
              ),
            },
            {
              id: "supportees",
              label: "Supportees",
              content: empty ? (
                <div className="space-y-4">
                  <FirstRunChecklist channelId="2" />
                  <EmptyState
                    icon={<Users className="h-8 w-8" />}
                    title="No subscribers yet"
                    description="Create a plan and share its link. Subscribers show up here once they fund an escrow."
                    action={
                      <Link href="/channel/2/manage" className={emptyAction}>
                        Create a plan
                      </Link>
                    }
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  <AutoCancelCard defaultOn threshold={3} />
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {supportees}
                  </div>
                </div>
              ),
            },
            {
              id: "both",
              label: "Both",
              content: empty ? (
                <EmptyState
                  icon={<Repeat className="h-8 w-8" />}
                  title="Nothing here yet"
                  description="As a supporter and a supportee, your subscriptions and subscribers both appear here."
                  action={
                    <Link href="/channel/1" className={emptyAction}>
                      Get started
                    </Link>
                  }
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {both}
                </div>
              ),
            },
          ]}
        />
      </main>
    </>
  );
}

export const metadata: Metadata = { title: "Dashboard" };
