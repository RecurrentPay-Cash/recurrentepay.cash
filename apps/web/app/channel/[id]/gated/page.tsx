import type { Metadata } from "next";
import { notFound } from "next/navigation";
import GatedView from "@/components/gated-view";
import { getChannel } from "@/lib/channels";

export default async function GatedContentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ state?: string; plan?: string; sub?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (getChannel(id) === undefined) notFound();
  return (
    <GatedView
      channelId={id}
      planId={sp.plan}
      stateKey={sp.state}
      subscriptionId={sp.sub}
    />
  );
}

export const metadata: Metadata = { title: "Content gating" };
