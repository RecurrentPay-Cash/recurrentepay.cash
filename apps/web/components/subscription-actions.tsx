"use client";

/**
 * Wallet-signed subscription actions: fund (top-up), withdraw, reactivate, and
 * the mutual modify/migrate (the counter-party's acceptance).
 *
 * Each action runs entirely in the app (add-app-side-tx):
 *
 *   read the covenant from Electrum-over-WSS → build with the shared builder →
 *   the wallet signs → the app broadcasts over the same Electrum WebSocket.
 *
 * There is no `prepare/*` call. `fund` needs a funds-category token UTXO;
 * `withdraw` needs a plain BCH UTXO for the supporter's presence; the network
 * fee comes from a wallet BCH UTXO. `modify`/`migrate` are **two-signature**: the
 * app builds the tx with both parties' presence inputs (the counterparty is the
 * proposal's initiator), this party signs, and the signed tx is handed back for
 * the counterparty to sign and relay — it is never broadcast alone.
 */
import { useState } from "react";
import Button from "./ui/button";
import Dialog from "./ui/dialog";
import { useToast } from "./ui/toast";
import { useWallet } from "./wallet-provider";
import { useAction } from "@/lib/use-action";
import type { SubscriptionView } from "@/lib/txserver";

type ActionKind = "fund" | "withdraw" | "reactivate" | "accept";

const COPY: Record<ActionKind, { title: string; description: string; confirm: string }> = {
  fund: {
    title: "Top up",
    description:
      "Adds funds to the escrow for future periods. Only available while the subscription is active.",
    confirm: "Top up",
  },
  withdraw: {
    title: "Withdraw",
    description:
      "Reclaims the balance above what the supportee is still owed. Periods that already elapsed stay with the supportee; withdrawing does not cancel.",
    confirm: "Withdraw",
  },
  reactivate: {
    title: "Reactivate",
    description:
      "Waives the arrears, pays the supportee the remaining balance, and starts fresh fully-funded periods. This is the only way to resume a paused subscription.",
    confirm: "Reactivate",
  },
  accept: {
    title: "Accept new terms",
    description:
      "Builds the two-signature tx for the supportee's proposed terms with both parties present. You sign your part; the supportee signs the other before it is broadcast.",
    confirm: "Sign the new terms",
  },
};

/**
 * The terms the supportee proposed (the warp-wired view keeps them on the sub).
 * `modify` carries `amountNext`/`periodNext`; `migrate` adds the new category.
 */
interface ProposedTermsView {
  kind: "modify" | "migrate";
  amountNext?: string;
  periodNext?: number;
  newFundsCategory?: string;
  newAmount?: string;
  newAmountNext?: string;
  /** The initiator's presence UTXO (the supportee; the second signature). */
  counterpartyInput?: { txid: string; vout: number; pkh: string; satoshis?: bigint };
}

export default function SubscriptionActions({
  view,
  onChanged,
  proposal,
}: {
  view: SubscriptionView;
  onChanged?: () => void;
  /** A pending `modify`/`migrate` proposal this party accepts (two-signature). */
  proposal?: ProposedTermsView;
}) {
  const wallet = useWallet();
  const toast = useToast();
  const [open, setOpen] = useState<ActionKind | null>(null);
  const { run, busy, error } = useAction(onChanged);

  const isSupporter = view.role === "supporter";
  const isPaused = view.status === "paused";

  async function execute(kind: ActionKind) {
    if (view.assetType === "oracle") {
      throw new Error("Oracle (BCH) subscriptions are read-only in the app for now.");
    }
    if (view.fundsCategory === undefined || view.fundsCategory === "") {
      throw new Error("This subscription's token category is not available; refresh the page.");
    }
    if (kind === "accept") {
      return run(acceptRequest(view, proposal));
    }
    return run({
      stateCategory: view.stateCategory,
      fundsCategory: view.fundsCategory,
      action: kind,
    });
  }

  async function onConfirm(kind: ActionKind) {
    try {
      const result = await execute(kind);
      if (result !== null) {
        setOpen(null);
        if (result.txid === null) {
          // Two-signature: this party signed; the counterparty signs, then relays.
          toast("Signed — waiting for the other party to sign and relay");
        } else {
          toast(`${COPY[kind].title} broadcast`);
        }
      }
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "The action failed.", "error");
    }
  }

  const actions: ActionKind[] = !isSupporter
    ? proposal === undefined || proposal.counterpartyInput === undefined
      ? []
      : ["accept"]
    : isPaused
      ? ["reactivate"]
      : ["fund", "withdraw"];

  if (actions.length === 0) return <span className="hidden" />;

  return (
    <>
      {actions.map((kind) => (
        <Button key={kind} size="sm" variant="secondary" onClick={() => setOpen(kind)}>
          {COPY[kind].title}
        </Button>
      ))}
      <Dialog
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open ? COPY[open].title : ""}
        description={`Subscription ${view.stateCategory.slice(0, 8)}…`}
      >
        {open !== null && (
          <div className="space-y-4">
            <p className="text-body-sm text-ink-muted">{COPY[open].description}</p>
            {error && (
              <p className="rounded-md border border-danger/30 bg-paper p-3 text-body-sm text-danger">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOpen(null)} disabled={busy}>
                Not now
              </Button>
              <Button onClick={() => void onConfirm(open)} loading={busy} disabled={busy}>
                {COPY[open].confirm}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}

/** The two-signature request for a pending modify/migrate proposal. */
function acceptRequest(
  view: SubscriptionView,
  proposal: ProposedTermsView | undefined,
): Parameters<ReturnType<typeof useAction>["run"]>[0] {
  if (proposal === undefined || proposal.counterpartyInput === undefined) {
    throw new Error("There is no pending proposal to accept.");
  }
  const base = {
    stateCategory: view.stateCategory,
    fundsCategory: view.fundsCategory ?? "",
    counterpartyInput: proposal.counterpartyInput,
  };
  if (proposal.kind === "modify") {
    return {
      ...base,
      action: "modify",
      terms: {
        amountNext: BigInt(proposal.amountNext ?? "0"),
        periodNext: proposal.periodNext ?? 0,
      },
    };
  }
  return {
    ...base,
    action: "migrate",
    migrate: {
      newFundsCategory: proposal.newFundsCategory ?? "",
      newAmount: BigInt(proposal.newAmount ?? "0"),
      newAmountNext: BigInt(proposal.newAmountNext ?? "0"),
    },
  };
}
