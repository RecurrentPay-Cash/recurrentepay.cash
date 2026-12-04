import Navbar from "@/components/navbar";
import Skeleton from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-8">
        <Skeleton className="h-36 w-full rounded-xl sm:h-48" />
        <Skeleton className="mt-4 h-10 w-56" />
        <Skeleton className="mt-2 h-4 w-full max-w-xl" />
        <Skeleton className="mt-6 h-7 w-40" />
        <Skeleton className="mt-4 h-40 w-full rounded-xl" />
        <Skeleton className="mt-4 h-64 w-full rounded-xl" />
      </main>
    </>
  );
}