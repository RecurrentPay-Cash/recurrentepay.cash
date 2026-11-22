import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/navbar";
import StatusChip from "@/components/ui/status-chip";
import Card from "@/components/ui/card";
import Amount from "@/components/ui/amount";
import SubTerms from "@/components/sub-terms";
import PullHistory, { PullEntry } from "@/components/pull-history";
import NotificationList, { Notice } from "@/components/notification-list";
import ReceiptCard from "@/components/receipt-card";
import FundDialogButton from "@/components/fund-dialog-button";
import WithdrawDialogButton from "@/components/withdraw-dialog-button";
import ReactivateDialogButton from "@/components/reactivate-dialog-button";
import CancelDialogButton from "@/components/cancel-dialog-button";
import PkhTransferDialogButton from "@/components/pkh-transfer-dialog-button";

const pulls: PullEntry[] = [
  {
    id: "pull-3",
    date: "Mar 1, 2026",
    amountMinor: "1000",
    unit: "USD",
    settleMinor: "200000",
    settleUnit: "BCH",
    txid: "9f2a…c41d",
    status: "paid",
  },
  {
    id: "pull-2",
    date: "Feb 1, 2026",
    amountMinor: "1000",
    unit: "USD",
    settleMinor: "198500",
    settleUnit: "BCH",
    txid: "71bc…0e9a",
    status: "paid",
  },
  {
    id: "pull-1",
    date: "Jan 1, 2026",
    amountMinor: "1000",
    unit: "USD",
    settleMinor: "197200",
    settleUnit: "BCH",
    txid: "3d08…b7f2",
    status: "paid",
  },
];

const notices: Notice[] = [
  {
    id: "n1",
    kind: "success",
    title: "Pull succeeded — 10.00 USD",
    detail: "Paid to the supportee automatically.",
    time: "Mar 1, 2026",
  },
  {
    id: "n2",
    kind: "info",
    title: "Top-up added 2 periods",
    detail: "Coverage went from 2 to 4 periods.",
    time: "Feb 18, 2026",
  },
  {
    id: "n3",
    kind: "info",
    title: "Subscription created",
    detail: "State NFT minted and escrow co-created.",
    time: "Jan 1, 2026",
  },
];

export default async function SubscriptionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ role?: string; status?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const role = sp.role === "supportee" ? "supportee" : "supporter";
  const paused = sp.status === "paused";
  const status = paused ? "paused" : "active";

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <Link href="/dashboard" className="text-body-sm text-link hover:underline">
          ← Dashboard
        </Link>

        <header className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-label uppercase text-ink-subtle">
              {role === "supportee" ? "Supportee" : "Supporter"}
            </p>
            <h1 className="mt-1 text-display text-ink">Pro plan</h1>
            <p className="mt-1 text-body text-ink-muted">
              <Amount minor="1000" unit="USD" /> / 30 days · settled in BCH via
              oracle
            </p>
            <p className="mt-1 font-mono text-body-sm text-ink-subtle">{id}</p>
          </div>
          <StatusChip status={status} />
        </header>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-6">
            <SubTerms
              amountMinor="1000"
              unit="USD"
              periodLabel="30 days"
              mode="A"
              denomination="Oracle · USD"
              settlement="BCH via oracle"
              supporterPkh="bchtest:q…supporter"
              supporteePkh="bchtest:q…supportee"
              servicePkh="bchtest:q…service"
              category={id}
            />
            <PullHistory pulls={pulls} />
          </div>

          <aside className="space-y-6">
            <Card className="p-5">
              <h2 className="text-title text-ink">
                {role === "supportee" ? "Subscription" : "Your subscription"}
              </h2>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-body-sm">
                <dt className="text-ink-muted">Balance</dt>
                <dd className="flex flex-col items-end text-ink">
                  <span>
                    <span className="text-ink-muted">≈ </span>
                    <Amount minor="4000" unit="USD" />
                  </span>
                  <span className="text-body-sm text-ink-subtle">
                    paid as <Amount minor="400000" unit="BCH" />
                  </span>
                </dd>
                {paused ? (
                  <>
                    <dt className="text-ink-muted">Status</dt>
                    <dd className="text-right text-ink">
                      Paused — 2 periods in arrears
                    </dd>
                  </>
                ) : (
                  <>
                    <dt className="text-ink-muted">Coverage</dt>
                    <dd className="text-right text-ink">4 periods</dd>
                    <dt className="text-ink-muted">Next payment</dt>
                    <dd className="text-right text-ink">In 12 days</dd>
                  </>
                )}
              </dl>

              <div className="mt-4 flex flex-wrap gap-2">
                {role === "supportee" ? (
                  <CancelDialogButton
                    role="supportee"
                    title="Pro plan"
                    amountMinor={1000}
                    unit="USD"
                    periodDays={30}
                    boundaryLabel="Mar 3, 2026"
                    boundaryInLabel="in 12 days"
                    refund={{
                      minor: "200000",
                      unit: "BCH",
                      equivalent: { minor: "2000", unit: "USD" },
                    }}
                  />
                ) : paused ? (
                  <>
                    <ReactivateDialogButton
                      title="Pro plan"
                      amountMinor="1000"
                      unit="USD"
                      periodLabel="30 days"
                      pausedPeriods={2}
                      payout={{
                        minor: "200000",
                        unit: "BCH",
                        equivalent: { minor: "2000", unit: "USD" },
                      }}
                      freshPeriodMinor="1000"
                      settleUnit="BCH"
                      settlementPerPeriodMinor="200000"
                      feeNote="1% per payment (min 1 unit), charged in BCH"
                    />
                    <CancelDialogButton
                      role="supporter"
                      title="Pro plan"
                      amountMinor={1000}
                      unit="USD"
                      periodDays={30}
                      boundaryLabel="Mar 3, 2026"
                      boundaryInLabel="in 12 days"
                      refund={{
                        minor: "200000",
                        unit: "BCH",
                        equivalent: { minor: "2000", unit: "USD" },
                      }}
                    />
                    <PkhTransferDialogButton currentPkh="bchtest:q…supporter" />
                  </>
                ) : (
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
                      refund={{
                        minor: "300000",
                        unit: "BCH",
                        equivalent: { minor: "3000", unit: "USD" },
                      }}
                    />
                    <PkhTransferDialogButton currentPkh="bchtest:q…supporter" />
                  </>
                )}
              </div>
            </Card>

            <NotificationList notices={notices} />
            {/* Hidden until receipts ship (post-MVP). */}
            <div className="hidden">
              <ReceiptCard
                id="RCPT-9F2A"
                snapshotAmountMinor="1000"
                unit="USD"
                periodLabel="30 days"
              />
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}

export const metadata: Metadata = { title: "Subscription" };
