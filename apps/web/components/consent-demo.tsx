"use client";

import { useState } from "react";
import ConsentDiff, { ConsentProposal, ProposalStatus } from "./consent-diff";
import Dialog from "./ui/dialog";
import CancelCard from "./cancel-card";

const modify: Omit<ConsentProposal, "status"> = {
  id: "p-modify",
  kind: "modify",
  initiatedBy: "counterparty",
  viewerRole: "supporter",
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
};

const migrate: Omit<ConsentProposal, "status"> = {
  id: "p-migrate",
  kind: "migrate",
  initiatedBy: "you",
  viewerRole: "supportee",
  expiresLabel: "in 23h",
  from: {
    amountMinor: "1250",
    unit: "PUSD",
    periodValue: 30,
    periodUnit: "days",
    assetLabel: "PUSD token",
  },
  to: {
    amountMinor: "1250",
    unit: "MUSD",
    periodValue: 30,
    periodUnit: "days",
    assetLabel: "MUSD token",
  },
  impact: {
    supporter: "The subscription switches to MUSD; only the unearned remainder migrates.",
    supportee: "You will receive MUSD instead of PUSD.",
  },
};

const rejected: Omit<ConsentProposal, "status"> = {
  id: "p-rejected",
  kind: "modify",
  initiatedBy: "you",
  viewerRole: "supportee",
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
    supporter: "They would pay 15.00 USD every 30 days (was 10.00 USD).",
    supportee: "You would receive 15.00 USD every 30 days (was 10.00 USD).",
  },
};

export default function ConsentDemo() {
  const [modifyStatus, setModifyStatus] = useState<ProposalStatus>("pending");
  const [migrateStatus, setMigrateStatus] = useState<ProposalStatus>("pending");
  const [cancelOpen, setCancelOpen] = useState(false);

  return (
    <div className="space-y-4">
      <ConsentDiff
        proposal={{ ...modify, status: modifyStatus }}
        onAccept={() => setModifyStatus("signed")}
        onReject={() => setModifyStatus("rejected")}
      />
      <ConsentDiff
        proposal={{ ...migrate, status: migrateStatus }}
        onRevoke={() => setMigrateStatus("revoked")}
      />
      <ConsentDiff
        proposal={{ ...rejected, status: "rejected" }}
        onCancelSub={() => setCancelOpen(true)}
      />

      <Dialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel subscription"
        description="Pro plan · as supportee"
      >
        <CancelCard
          role="supportee"
          title="Pro plan"
          amountMinor="1000"
          unit="USD"
          periodDays={30}
          boundaryLabel="Mar 3, 2026"
          boundaryInLabel="in 12 days"
          refund={{
            minor: "123456",
            unit: "BCH",
            equivalent: { minor: "300", unit: "USD" },
          }}
          onSchedule={() => setCancelOpen(false)}
          onNotNow={() => setCancelOpen(false)}
        />
      </Dialog>
    </div>
  );
}