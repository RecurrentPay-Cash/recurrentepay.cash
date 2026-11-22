"use client";

import { ArrowRight, Clock, Info } from "lucide-react";
import Button from "./ui/button";
import Card from "./ui/card";
import Amount from "./ui/amount";
import { cn } from "@/lib/cn";
import { PeriodUnit, humanizePeriod } from "@/lib/period";
import { UnitKey } from "@/lib/units";

export interface ConsentTerms {
  amountMinor: string;
  unit: UnitKey;
  periodValue: number;
  periodUnit: PeriodUnit;
  /** e.g. "BCH via oracle · USD" or "PUSD token" — shown for migrate. */
  assetLabel?: string;
}

export type ProposalStatus =
  | "pending"
  | "signed"
  | "broadcast"
  | "expired"
  | "revoked"
  | "rejected"
  | "void";

export interface ConsentProposal {
  id: string;
  kind: "modify" | "migrate";
  from: ConsentTerms;
  to: ConsentTerms;
  status: ProposalStatus;
  /** Whether the viewer proposed it or is the counterparty. */
  initiatedBy: "you" | "counterparty";
  viewerRole: "supporter" | "supportee";
  expiresLabel?: string;
  impact?: { supporter: string; supportee: string };
}

const STATUS: Record<
  ProposalStatus,
  { label: string; className: string }
> = {
  pending: {
    label: "Awaiting signature",
    className:
      "text-[#8a5a00] dark:text-[#f5c66b]",
  },
  signed: {
    label: "Signed",
    className: "bg-cyan-50 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-200",
  },
  broadcast: {
    label: "Broadcast",
    className:
      "bg-green-50 text-green-800 dark:bg-green-900/40 dark:text-green-200",
  },
  expired: { label: "Expired", className: "text-ink-subtle" },
  revoked: { label: "Revoked", className: "text-ink-subtle" },
  rejected: { label: "Rejected", className: "text-ink-subtle" },
  void: {
    label: "Void — subscription spent",
    className: "text-ink-subtle",
  },
};

function TermsBlock({
  label,
  terms,
  highlight,
}: {
  label: string;
  terms: ConsentTerms;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border p-3",
        highlight
          ? "border-cyan-500/60 bg-cyan-50/50 dark:bg-cyan-900/20"
          : "border-border bg-paper",
      )}
    >
      <p
        className={cn(
          "text-label uppercase",
          highlight ? "text-cyan-700 dark:text-cyan-200" : "text-ink-subtle",
        )}
      >
        {label}
      </p>
      <div className="mt-2 space-y-1 text-body-sm">
        <div className="flex items-baseline gap-1.5">
          <Amount minor={terms.amountMinor} unit={terms.unit} className="text-ink" />
          <span className="text-ink-muted">
            / {humanizePeriod(terms.periodValue, terms.periodUnit)}
          </span>
        </div>
        {terms.assetLabel && (
          <p className="text-ink-muted">{terms.assetLabel}</p>
        )}
      </div>
    </div>
  );
}

/**
 * Mutual-consent diff (modify / migrate). Presentational — the proposal is stored
 * off-chain and **rebuilt at signing time**, never replayed as stored bytes.
 */
export default function ConsentDiff({
  proposal,
  onAccept,
  onReject,
  onRevoke,
  onCancelSub,
}: {
  proposal: ConsentProposal;
  onAccept?: () => void;
  onReject?: () => void;
  onRevoke?: () => void;
  onCancelSub?: () => void;
}) {
  const status = STATUS[proposal.status];
  const isMigrate = proposal.kind === "migrate";
  const canAccept =
    proposal.status === "pending" && proposal.initiatedBy === "counterparty";
  const canRevoke =
    proposal.status === "pending" && proposal.initiatedBy === "you";

  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-title text-ink">
            {isMigrate ? "Asset migration proposal" : "Terms change proposal"}
          </h3>
          <p className="text-body-sm text-ink-muted">
            {proposal.initiatedBy === "you"
              ? "Proposed by you"
              : "Proposed by the supportee"}
            {proposal.expiresLabel ? ` · expires ${proposal.expiresLabel}` : ""}
          </p>
        </div>
        <span
          className={cn(
            "inline-flex items-center rounded-pill px-3 py-1 text-label",
            status.className,
          )}
          style={
            proposal.status === "pending"
              ? { backgroundColor: "var(--color-warning-bg)" }
              : undefined
          }
        >
          {status.label}
        </span>
      </div>

      <div className="grid items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
        <TermsBlock label="Current" terms={proposal.from} />
        <div className="flex justify-center text-ink-subtle">
          <ArrowRight className="h-5 w-5" />
        </div>
        <TermsBlock label="Proposed" terms={proposal.to} highlight />
      </div>

      {isMigrate && (
        <p className="flex gap-2 rounded-lg border border-border bg-paper-muted p-3 text-body-sm text-ink-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          Only the <strong className="text-ink">unearned remainder</strong> is
          migrated, after the settle. Earned periods are paid out first.
        </p>
      )}

      {proposal.impact && (
        <div>
          <h4 className="text-label uppercase text-ink-subtle">Impact</h4>
          <ul className="mt-2 space-y-1 text-body-sm">
            <li className={cn(proposal.viewerRole === "supporter" ? "text-ink" : "text-ink-muted")}>
              <strong>{proposal.viewerRole === "supporter" ? "You (supporter)" : "Supporter"}:</strong>{" "}
              {proposal.impact.supporter}
            </li>
            <li className={cn(proposal.viewerRole === "supportee" ? "text-ink" : "text-ink-muted")}>
              <strong>{proposal.viewerRole === "supportee" ? "You (supportee)" : "Supportee"}:</strong>{" "}
              {proposal.impact.supportee}
            </li>
          </ul>
        </div>
      )}

      {(proposal.status === "pending" || proposal.status === "signed") && (
        <p className="flex gap-2 text-body-sm text-ink-subtle">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" />
          Rebuilt at signing time — any intervening spend is picked up (never a
          replay of stored bytes). The supportee pays the network fee.
        </p>
      )}

      {proposal.status === "rejected" &&
        proposal.viewerRole === "supportee" &&
        onCancelSub && (
          <div className="rounded-lg border border-border bg-paper-muted p-4">
            <p className="text-body-sm text-ink">
              <strong>The supporter rejected this change.</strong> The
              subscription keeps its current terms. You can cancel this
              subscription instead.
            </p>
            <div className="mt-3 flex justify-end">
              <Button variant="secondary" onClick={onCancelSub}>
                Cancel subscription
              </Button>
            </div>
          </div>
        )}

      {proposal.status === "pending" && (canAccept || canRevoke) && (
        <div className="flex justify-end gap-2">
          {canRevoke && (
            <Button variant="secondary" onClick={onRevoke}>
              Revoke proposal
            </Button>
          )}
          {canAccept && (
            <>
              {onReject && (
                <Button variant="secondary" onClick={onReject}>
                  Reject changes
                </Button>
              )}
              <Button onClick={onAccept}>Accept</Button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}