"use client";

/** Client-side data hooks for the txserver reads. */
import { useCallback, useEffect, useState } from "react";
import { txserver, type PullView, type SubscriptionView } from "@/lib/txserver";
import { useWallet } from "@/components/wallet-provider";

interface Resource<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

function useAuthedResource<T>(
  load: (() => Promise<T>) | null,
  deps: unknown[],
): Resource<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(load !== null);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (load === null) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setData(await load());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Request failed.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  return { data, loading, error, refetch };
}

/** The caller's subscriptions, filtered by role. */
export function useSubscriptions(role?: "supporter" | "supportee" | "service") {
  const { session } = useWallet();
  const load =
    session === null
      ? null
      : () => txserver.listSubscriptions(role === undefined ? {} : { role });
  return useAuthedResource<SubscriptionView[]>(load, [session?.token, role]);
}

/** One subscription by state-NFT category. */
export function useSubscription(stateCategory: string | undefined) {
  const { session } = useWallet();
  const load =
    session === null || stateCategory === undefined
      ? null
      : () => txserver.getSubscription(stateCategory);
  return useAuthedResource<SubscriptionView>(load, [
    session?.token,
    stateCategory,
  ]);
}

/** The caller's notification log. */
export function useNotifications() {
  const { session } = useWallet();
  const load = session === null ? null : () => txserver.listNotifications();
  return useAuthedResource(load, [session?.token]);
}

/** A subscription's pull (payment) history. */
export function usePulls(stateCategory: string | undefined) {
  const { session } = useWallet();
  const load =
    session === null || stateCategory === undefined
      ? null
      : () => txserver.listPulls(stateCategory);
  return useAuthedResource<PullView[]>(load, [
    session?.token,
    stateCategory,
  ]);
}
