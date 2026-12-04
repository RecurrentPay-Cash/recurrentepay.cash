import Navbar from "@/components/navbar";
import Skeleton from "@/components/ui/skeleton";
import PlanCardSkeleton from "@/components/skeletons/plan-card-skeleton";
import SubscriptionCardSkeleton from "@/components/skeletons/subscription-card-skeleton";

export default function Loading() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-5xl space-y-8 px-6 py-8">
        <Skeleton className="h-36 w-full rounded-xl sm:h-48" />
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-4 w-full max-w-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-9 w-28" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <PlanCardSkeleton key={index} />
          ))}
        </div>
        <Skeleton className="h-7 w-48" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <SubscriptionCardSkeleton key={index} />
          ))}
        </div>
      </main>
    </>
  );
}