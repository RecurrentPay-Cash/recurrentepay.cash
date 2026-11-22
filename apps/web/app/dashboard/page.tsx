import type { Metadata } from "next";
import Navbar from "@/components/navbar";
import DashboardView from "@/components/dashboard-view";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; offline?: string; empty?: string }>;
}) {
  const params = await searchParams;
  const role =
    params.role === "supportees" || params.role === "both"
      ? params.role
      : "supporters";

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-display text-ink">Dashboard</h1>
            <p className="mt-1 text-body text-ink-muted">
              Subscriptions you pay and subscriptions you receive, grouped by role.
            </p>
          </div>
        </div>

        <DashboardView
          defaultRole={role}
          empty={params.empty === "1"}
          offline={params.offline === "1"}
        />
      </main>
    </>
  );
}

export const metadata: Metadata = { title: "Dashboard" };
