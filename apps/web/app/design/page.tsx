"use client";

import { useState } from "react";
import { Plus, Wallet, Users, Bell } from "lucide-react";
import Button from "@/components/ui/button";
import StatusChip from "@/components/ui/status-chip";
import Amount from "@/components/ui/amount";
import { Field, Input } from "@/components/ui/field";
import EmptyState from "@/components/ui/empty-state";
import Switch from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import Dialog from "@/components/ui/dialog";
import Tabs from "@/components/ui/tabs";
import SubscriptionCard from "@/components/subscription-card";
import CancelCard from "@/components/cancel-card";
import ConsentDiff from "@/components/consent-diff";
import ReactivatePreview from "@/components/reactivate-preview";
import WithdrawPreview from "@/components/withdraw-preview";
import FundPreview from "@/components/fund-preview";
import DunningNotice from "@/components/dunning-notice";
import PkhTransferPreview from "@/components/pkh-transfer-preview";
import SubscriptionCardSkeleton from "@/components/skeletons/subscription-card-skeleton";
import PlanCardSkeleton from "@/components/skeletons/plan-card-skeleton";
import ErrorState from "@/components/error-state";
import ConnectionBanner from "@/components/connection-banner";
import ThemeToggle from "../theme-toggle";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-12">
      <h2 className="text-headline text-ink">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function MockSubCard({ title = "Pro plan" }: { title?: string }) {
  return (
    <SubscriptionCard
      role="supporter"
      title={title}
      amountMinor={1000}
      unit="USD"
      periodDays={30}
      status="active"
      nextPaymentLabel="Next payment in 12 days"
      settlementNote="Settled in BCH via oracle"
      actions={
        <>
          <Button size="sm" variant="secondary">
            Details
          </Button>
          <Button size="sm">Top up</Button>
        </>
      }
    />
  );
}

export default function DesignPage() {
  const toast = useToast();
  const [signOpen, setSignOpen] = useState(false);
  const [switchOn, setSwitchOn] = useState(true);
  const [fundPeriods, setFundPeriods] = useState(2);
  const [reactivatePeriods, setReactivatePeriods] = useState(1);
  const [transferAddress, setTransferAddress] = useState(
    "bitcoincash:qnewaddress000000000000000000000000",
  );
  const [transferConfirmed, setTransferConfirmed] = useState(true);

  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <header className="flex items-center justify-between gap-4">
        <div>
          <a
            href="/design/tokens"
            className="text-body-sm text-link hover:underline"
          >
            ← Design tokens
          </a>
          <h1 className="mt-2 text-display text-ink">Components</h1>
          <p className="text-body text-ink-muted">
            Primitive layer, built against the DESIGN.md tokens. Hand-rolled, no UI deps.
          </p>
        </div>
        <ThemeToggle />
      </header>

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Destructive</Button>
          <Button loading>Loading</Button>
          <Button disabled>Disabled</Button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button size="sm">Small</Button>
          <Button size="md">Medium</Button>
          <Button size="lg">Large</Button>
        </div>
      </Section>

      <Section title="Inputs">
        <div className="grid max-w-2xl gap-5 sm:grid-cols-2">
          <Field label="Amount">
            {(props) => <Input {...props} type="number" placeholder="0.00250000" />}
          </Field>
          <Field label="Period" hint="Days between payments.">
            {(props) => <Input {...props} type="number" defaultValue={30} />}
          </Field>
          <Field label="Payout address" error="Not a valid BCH address.">
            {(props) => <Input {...props} defaultValue="bchtest:qxyz" />}
          </Field>
          <Field label="Plan name" required>
            {(props) => <Input {...props} placeholder="Pro plan" />}
          </Field>
        </div>
      </Section>

      <Section title="Status">
        <div className="flex flex-wrap gap-3">
          <StatusChip status="active" />
          <StatusChip status="paused" />
          <StatusChip status="canceled" />
        </div>
        <p className="mt-2 text-body-sm text-ink-muted">
          Label plus color, never color alone.
        </p>
      </Section>

      <Section title="Amounts">
        <div className="flex flex-col gap-1">
          <Amount minor={250000} unit="BCH" className="text-title text-ink" />
          <Amount minor={1250} unit="PUSD" className="text-title text-ink" />
          <Amount minor={500} unit="USD" className="text-title text-ink" />
          <Amount minor={5000} unit="XAU" className="text-title text-ink" />
          <Amount minor={123456} unit="MUSD" className="text-body text-ink-muted" />
        </div>
        <p className="mt-2 text-body-sm text-ink-muted">
          Tabular figures keep the columns aligned.
        </p>
      </Section>

      <Section title="Cards (planned subscription card)">
        <div className="grid gap-4 sm:grid-cols-2">
          <MockSubCard />
          <MockSubCard title="Supporter plan" />
        </div>
      </Section>

      <Section title="Tabs (role switch)">
        <Tabs
          defaultValue="supporters"
          items={[
            {
              id: "supporters",
              label: "Supporters",
              content: <MockSubCard title="Your subscription" />,
            },
            {
              id: "supportees",
              label: "Supportees",
              content: <MockSubCard title="Your plan" />,
            },
            {
              id: "both",
              label: "Both",
              content: (
                <p className="text-body text-ink-muted">
                  Dual-role view stacks both groups; each card is labeled by role.
                </p>
              ),
            },
          ]}
        />
      </Section>

      <Section title="Empty state">
        <div className="space-y-4">
          <EmptyState
            icon={<Wallet className="h-8 w-8" />}
            title="No subscriptions yet"
            description="Connect a WizardConnect wallet and subscribe to a plan to see it here."
            action={
              <Button>
                <Plus className="h-4 w-4" />
                Create subscription
              </Button>
            }
          />
          <EmptyState
            icon={<Users className="h-8 w-8" />}
            title="No subscribers yet"
            description="Share a plan link. A subscriber appears here once they fund an escrow."
            action={<Button variant="secondary">View channel</Button>}
          />
          <EmptyState
            icon={<Bell className="h-8 w-8" />}
            title="You're all caught up"
            description="No unread notifications right now."
          />
        </div>
      </Section>

      <Section title="Toast & switches">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => toast("Link copied to clipboard")}>
              Success toast
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                toast("Couldn't copy — select the link manually", "warning")
              }
            >
              Warning toast
            </Button>
            <Button
              variant="secondary"
              onClick={() => toast("Something failed — try again", "error")}
            >
              Error toast
            </Button>
          </div>
          <div className="flex items-center gap-3">
            <Switch
              checked={switchOn}
              onCheckedChange={setSwitchOn}
              label="Demo toggle"
            />
            <span className="text-body-sm text-ink-muted">
              Switch (controlled)
            </span>
          </div>
        </div>
      </Section>

      <Section title="Dialog (signing sheet)">
        <Button onClick={() => setSignOpen(true)}>Open signing sheet</Button>
        <Dialog
          open={signOpen}
          onClose={() => setSignOpen(false)}
          title="Review signing"
          description="Check the amount and period before signing in your wallet."
          footer={
            <>
              <Button variant="secondary" onClick={() => setSignOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => setSignOpen(false)}>Sign & send</Button>
            </>
          }
        >
          <div className="grid gap-2 rounded-lg border border-border bg-paper-muted p-4 text-body-sm">
            <div className="flex justify-between">
              <span className="text-ink-muted">Amount</span>
              <Amount minor={250000} unit="BCH" />
            </div>
            <div className="flex justify-between">
              <span className="text-ink-muted">Period</span>
              <span className="tabular-nums text-ink">30 days</span>
            </div>
          </div>
        </Dialog>
      </Section>

      <Section title="Fund / top-up preview">
        <FundPreview
          title="Pro plan"
          amountMinor="1000"
          unit="USD"
          periodLabel="30 days"
          settleUnit="BCH"
          periodsToAdd={fundPeriods}
          onPeriodsChange={setFundPeriods}
          currentCoverage={4}
          currentBalance={{
            minor: "400000",
            unit: "BCH",
            equivalent: { minor: "4000", unit: "USD" },
          }}
          costSettlement={{
            minor: (200000 * fundPeriods).toString(),
            unit: "BCH",
            equivalent: {
              minor: (1000 * fundPeriods).toString(),
              unit: "USD",
            },
          }}
          straysAbsorbed={{
            minor: "50000",
            unit: "BCH",
            equivalent: { minor: "500", unit: "USD" },
          }}
          foreignTokensReturned={2}
          onFund={() => {}}
          onNotNow={() => {}}
        />

        <div className="mt-6 rounded-xl border border-border bg-paper p-5">
          <h3 className="mb-3 text-title text-ink">Wrong-asset block</h3>
          <FundPreview
            title="Creator tier"
            amountMinor="1250"
            unit="PUSD"
            periodLabel="30 days"
            settleUnit="PUSD"
            periodsToAdd={1}
            onPeriodsChange={() => {}}
            currentCoverage={1}
            costSettlement={{ minor: "1250", unit: "PUSD" }}
            wrongAsset
            onFund={() => {}}
            onNotNow={() => {}}
          />
        </div>
      </Section>

      <Section title="Dunning notice">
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
          />
          <DunningNotice
            role="supportee"
            title="Pro plan · bob"
            periods={2}
            autoCancelAfter={3}
          />
        </div>
      </Section>

      <Section title="Consent diff (modify)">
        <ConsentDiff
          proposal={{
            id: "design-modify",
            kind: "modify",
            initiatedBy: "counterparty",
            viewerRole: "supporter",
            status: "pending",
            expiresLabel: "in 23h",
            from: {
              amountMinor: "1000",
              unit: "USD",
              periodValue: 30,
              periodUnit: "days",
            },
            to: {
              amountMinor: "1500",
              unit: "USD",
              periodValue: 30,
              periodUnit: "days",
            },
            impact: {
              supporter: "You will pay 15.00 USD every 30 days (was 10.00 USD).",
              supportee: "You will receive 15.00 USD every 30 days (was 10.00 USD).",
            },
          }}
          onAccept={() => {}}
          onReject={() => {}}
        />
      </Section>

      <Section title="Reactivate preview">
        <ReactivatePreview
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
          periodsToFund={reactivatePeriods}
          onPeriodsChange={setReactivatePeriods}
          feeNote="1% per payment (min 1 unit), charged in BCH"
          onReactivate={() => {}}
          onNotNow={() => {}}
        />
      </Section>

      <Section title="Withdraw preview">
        <WithdrawPreview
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
          onWithdraw={() => {}}
          onNotNow={() => {}}
        />
      </Section>

      <Section title="setPkh transfer (supporter)">
        <PkhTransferPreview
          currentPkh="bitcoincash:qoldaddress00000000000000000000000"
          address={transferAddress}
          onAddressChange={setTransferAddress}
          confirmed={transferConfirmed}
          onConfirmChange={setTransferConfirmed}
          canTransfer
          onTransfer={() => {}}
          onNotNow={() => {}}
        />
      </Section>

      <Section title="Loading skeletons">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <SubscriptionCardSkeleton />
          <PlanCardSkeleton />
          <SubscriptionCardSkeleton />
        </div>
      </Section>

      <Section title="Error & connection states">
        <div className="space-y-4">
          <ConnectionBanner reason="txserver" />
          <ConnectionBanner reason="offline" />
          <ErrorState
            title="Something went wrong"
            description="The page couldn't load. This is usually temporary — try again, or head back home."
            reference="ERR-9F2A"
            actions={<Button>Try again</Button>}
          />
        </div>
      </Section>

      <Section title="Cancel card">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-border bg-paper p-5">
            <h3 className="mb-4 text-title text-ink">Supporter (oracle sub)</h3>
            <CancelCard
              role="supporter"
              title="Pro plan"
              amountMinor={1000}
              unit="USD"
              periodDays={30}
              boundaryLabel="Mar 3, 2026"
              boundaryInLabel="in 12 days"
              refund={{ minor: 123456, unit: "BCH", equivalent: { minor: 300, unit: "USD" } }}
              onSchedule={() => {}}
              onNotNow={() => {}}
            />
          </div>

          <div className="rounded-xl border border-border bg-paper p-5">
            <h3 className="mb-4 text-title text-ink">Supportee (token sub)</h3>
            <CancelCard
              role="supportee"
              title="Creator tier"
              amountMinor={1250}
              unit="PUSD"
              periodDays={30}
              boundaryLabel="Feb 28, 2026"
              boundaryInLabel="in 9 days"
              refund={{ minor: 2000, unit: "PUSD" }}
              onSchedule={() => {}}
              onNotNow={() => {}}
            />
          </div>

          <div className="rounded-xl border border-border bg-paper p-5 lg:col-span-2">
            <h3 className="mb-4 text-title text-ink">
              Pending (scheduled, gold sub)
            </h3>
            <CancelCard
              role="supporter"
              title="Gold plan"
              amountMinor={5000}
              unit="XAU"
              periodDays={30}
              boundaryLabel="Mar 12, 2026"
              boundaryInLabel="in 21 days"
              refund={{
                minor: 234567,
                unit: "BCH",
                equivalent: { minor: 5000, unit: "XAU" },
              }}
              pending={{ boundaryLabel: "Mar 12, 2026" }}
              onRevoke={() => {}}
            />
          </div>
        </div>
      </Section>
    </main>
  );
}