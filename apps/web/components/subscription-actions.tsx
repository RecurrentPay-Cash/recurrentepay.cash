"use client";

/**
 * Wallet-signed subscription actions: fund (top-up), withdraw, reactivate.
 *
 * Each action runs `txserver prepare → WizardConnect sign → txserver broadcast`
 * against the caller's wallet UTXOs. Input selection uses the derived receive
 * addresses so the wallet can build `inputPaths`. If the txserver does not yet
 * return `sourceOutputs` (handoff §5) or expose the funds category (handoff §15)
 * the action surfaces a clear error instead of faking a signature.
 */
import { useState } from "react";
import Button from "./ui/button";
import Dialog from "./ui/dialog";
import { useToast } from "./ui/toast";
import { useWallet } from "./wallet-provider";
import { usePreparedAction } from "@/lib/use-action";
import {
  selectBchInput,
  selectTokenInput,
  walletInputs,
} from "@/lib/actions";
import {
  toRawInput,
  toRawTokenInput,
  txserver,
  type SubscriptionView,
} from "@/lib/txserver";

type ActionKind = "fund" | "withdraw" | "reactivate";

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
};

export default function SubscriptionActions({
  view,
  onChanged,
}: {
  view: SubscriptionView;
  onChanged?: () => void;
}) {
  const wallet = useWallet();
  const toast = useToast();
  const [open, setOpen] = useState<ActionKind | null>(null);
  const { run, busy, error } = usePreparedAction(onChanged);

  const isSupporter = view.role === "supporter";
  const isPaused = view.status === "paused";

  async function loadInputs() {
    const utxos = await wallet.walletUtxos();
    return walletInputs(utxos, wallet.addresses);
  }

  /**
   * The sub's funds category. The view does not expose it directly (handoff §15),
   * so fall back to the linked plan's `asset` when it is a 32-byte category.
   */
  async function resolveFundsCategory(): Promise<string | undefined> {
    if (view.fundsCategory !== undefined) return view.fundsCategory;
    if (view.channelId === undefined) return undefined;
    try {
      const channel = await txserver.getChannel(view.channelId);
      const plan = channel.plans.find((candidate) => candidate.id === view.planId);
      const asset = plan?.asset;
      return asset !== undefined && /^[0-9a-f]{64}$/i.test(asset)
        ? asset
        : undefined;
    } catch {
      return undefined;
    }
  }

  async function execute(kind: ActionKind) {
    try {
      const inputs = await loadInputs();
      if (kind === "fund") {
        if (view.assetType === "oracle") {
          throw new Error(
            "Oracle top-up is not exposed by the txserver yet (handoff §16).",
          );
        }
        const fundsCategory = await resolveFundsCategory();
        if (fundsCategory === undefined) {
          throw new Error(
            "The subscription's token category is not available (handoff §15).",
          );
        }
        const input = selectTokenInput(
          inputs,
          fundsCategory,
          BigInt(view.amountNext),
        );
        if (input === null) {
          throw new Error("Your wallet holds no matching token to top up with.");
        }
        const result = await run(
          () =>
            txserver.prepareTokenFund(view.stateCategory, {
              funderInput: toRawTokenInput(input.utxo),
            }),
          (signed) => txserver.broadcastTokenFund(view.stateCategory, signed),
        );
        return result;
      }

      if (kind === "withdraw") {
        const input = selectBchInput(inputs);
        if (input === null) {
          throw new Error("Your wallet holds no BCH to pay the presence input.");
        }
        if (view.assetType === "oracle") {
          return run(
            () =>
              txserver.prepareOracleWithdraw(view.stateCategory, {
                supporterInput: toRawInput(input.utxo),
              }),
            (signed) => txserver.broadcastOracleWithdraw(view.stateCategory, signed),
          );
        }
        return run(
          () =>
            txserver.prepareTokenWithdraw(view.stateCategory, {
              supporterInput: toRawInput(input.utxo),
            }),
          (signed) => txserver.broadcastTokenWithdraw(view.stateCategory, signed),
        );
      }

      // reactivate
      if (view.assetType === "oracle") {
        const input = selectBchInput(inputs);
        if (input === null) {
          throw new Error("Your wallet holds no BCH to fund the fresh period.");
        }
        return run(
          () =>
            txserver.prepareOracleReactivate(view.stateCategory, {
              fundingInputs: [toRawInput(input.utxo)],
            }),
          (signed) => txserver.broadcastOracleReactivate(view.stateCategory, signed),
        );
      }
      const fundsCategory = await resolveFundsCategory();
      if (fundsCategory === undefined) {
        throw new Error(
          "The subscription's token category is not available (handoff §15).",
        );
      }
      const input = selectTokenInput(
        inputs,
        fundsCategory,
        BigInt(view.amountNext),
      );
      if (input === null) {
        throw new Error("Your wallet holds no matching token for the fresh period.");
      }
      return run(
        () =>
          txserver.prepareTokenReactivate(view.stateCategory, {
            fundingInputs: [toRawTokenInput(input.utxo)],
          }),
        (signed) => txserver.broadcastTokenReactivate(view.stateCategory, signed),
      );
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "The action failed.", "error");
      return null;
    }
  }

  async function onConfirm(kind: ActionKind) {
    const result = await execute(kind);
    if (result !== null) {
      setOpen(null);
      toast(`${COPY[kind].title} broadcast`);
    }
  }

  const actions: ActionKind[] = isSupporter
    ? isPaused
      ? ["reactivate"]
      : ["fund", "withdraw"]
    : [];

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