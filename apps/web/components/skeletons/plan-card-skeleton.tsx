import Card from "../ui/card";
import Skeleton from "../ui/skeleton";

export default function PlanCardSkeleton() {
  return (
    <Card className="space-y-3 p-5">
      <div className="flex items-baseline justify-between gap-2">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-5 w-28" />
      </div>
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
      <div className="space-y-1">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-4 w-32" />
      </div>
      <Skeleton className="mt-2 h-9 w-24" />
    </Card>
  );
}