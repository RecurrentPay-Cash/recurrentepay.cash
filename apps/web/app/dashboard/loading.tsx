import Navbar from "@/components/navbar";
import Skeleton from "@/components/ui/skeleton";
import SubscriptionCardSkeleton from "@/components/skeletons/subscription-card-skeleton";

export default function Loading() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-5xl px-6 py-10">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="mt-2 h-4 w-72" />
        <div className="mt-6 flex gap-2">
          <Skeleton className="h-9 w-24 rounded-pill" />
          <Skeleton className="h-9 w-24 rounded-pill" />
          <Skeleton className="h-9 w-20 rounded-pill" />
        </div>
        <div className="mt-6 space-y-4">
          <Skeleton className="h-20 w-full rounded-xl" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <SubscriptionCardSkeleton key={index} />
            ))}
          </div>
        </div>
      </main>
    </>
  );
}