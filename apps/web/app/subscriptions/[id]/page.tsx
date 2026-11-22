import type { Metadata } from "next";
import SubscriptionDetailView from "@/components/subscription-detail-view";

export default async function SubscriptionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SubscriptionDetailView stateCategory={id} />;
}

export const metadata: Metadata = { title: "Subscription" };
