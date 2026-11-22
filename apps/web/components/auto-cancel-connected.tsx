"use client";

/**
 * Channel-level auto-cancel setting (supportee). Loads the effective policy from
 * the txserver (`GET /offchain/channel/auto-cancel`) and saves changes
 * (`PUT …`). The card stays local-only when there is no session (design preview).
 */
import { useEffect, useState } from "react";
import AutoCancelCard from "./auto-cancel-card";
import { useWallet } from "./wallet-provider";
import { useToast } from "./ui/toast";
import { txserver, type ChannelAutoCancelPolicy } from "@/lib/txserver";

export default function AutoCancelConnected() {
  const wallet = useWallet();
  const toast = useToast();
  const [policy, setPolicy] = useState<ChannelAutoCancelPolicy | null>(null);

  useEffect(() => {
    if (wallet.session === null) return;
    let cancelled = false;
    txserver
      .channelAutoCancelPolicy()
      .then((loaded) => {
        if (!cancelled) setPolicy(loaded);
      })
      .catch(() => {
        // No channel yet, or the endpoint is unavailable — keep the local card.
      });
    return () => {
      cancelled = true;
    };
  }, [wallet.session?.token]);

  return (
    <AutoCancelCard
      key={`${policy?.enabled ?? "off"}-${policy?.thresholdPeriods ?? 3}-${policy?.graceSeconds ?? 0}`}
      defaultOn={policy?.enabled ?? false}
      threshold={policy?.thresholdPeriods ?? 3}
      graceSeconds={policy?.graceSeconds ?? 0}
      onSave={async (next) => {
        try {
          const saved = await txserver.setChannelAutoCancelPolicy(next);
          setPolicy(saved);
          toast("Auto-cancel policy saved");
        } catch (cause) {
          toast(
            cause instanceof Error ? cause.message : "Could not save the policy",
            "error",
          );
        }
      }}
    />
  );
}
