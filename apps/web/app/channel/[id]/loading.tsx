import Navbar from "@/components/navbar";
import Skeleton from "@/components/ui/skeleton";
import PlanCardSkeleton from "@/components/skeletons/plan-card-skeleton";

export default function Loading() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-4xl px-6 py-8">
        <Skeleton className="h-36 w-full rounded-xl sm:h-48" />
        <Skeleton className="mt-4 h-10 w-64" />
        <Skeleton className="mt-2 h-4 w-full max-w-xl" />
        <Skeleton className="mt-6 h-7 w-40" />
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <PlanCardSkeleton key={index} />
          ))}
        </div>
      </main>
    </>
  );
}