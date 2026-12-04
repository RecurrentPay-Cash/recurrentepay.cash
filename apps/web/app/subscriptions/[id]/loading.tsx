import Navbar from "@/components/navbar";
import Skeleton from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="mt-3 h-10 w-56" />
        <Skeleton className="mt-2 h-4 w-64" />
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-6">
            <Skeleton className="h-56 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
          <div className="space-y-6">
            <Skeleton className="h-64 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        </div>
      </main>
    </>
  );
}