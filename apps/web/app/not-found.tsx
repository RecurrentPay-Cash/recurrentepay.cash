import Link from "next/link";
import Navbar from "@/components/navbar";
import { cn } from "@/lib/cn";

const primary =
  "inline-flex h-10 items-center gap-2 rounded-md bg-cyan-500 px-4 text-body font-medium text-on-accent transition-colors hover:bg-cyan-600";
const secondary =
  "inline-flex h-10 items-center gap-2 rounded-md border border-border bg-paper px-4 text-body font-medium text-ink transition-colors hover:bg-paper-muted";
const ghost =
  "inline-flex h-10 items-center gap-2 rounded-md px-3 text-body font-medium text-cyan-700 transition-colors hover:bg-cyan-50 dark:text-cyan-300 dark:hover:bg-cyan-900/30";

export default function NotFound() {
  return (
    <>
      <Navbar />
      <main className="mx-auto grid max-w-5xl gap-10 px-6 py-16 lg:grid-cols-2 lg:items-center">
        <div>
          <p className="text-label uppercase text-ink-subtle">404 — not found</p>
          <h1 className="mt-2 font-display text-display text-ink">
            This page wandered off.
          </h1>
          <p className="mt-3 max-w-md text-body text-ink-muted">
            The page doesn&apos;t exist, or the channel/subscription link is
            invalid or has been removed.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/" className={primary}>
              Back to home
            </Link>
            <Link href="/dashboard" className={secondary}>
              Dashboard
            </Link>
            <Link href="/docs" className={ghost}>
              Browse docs
            </Link>
          </div>
        </div>

        <div className="bg-current-gradient rounded-2xl p-6 sm:p-10">
          <div className="rounded-xl bg-paper p-8 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/recurrentpay-cash-iso.svg"
              width={48}
              height={48}
              alt=""
              className="mx-auto"
            />
            <p className="mt-3 font-display text-[5rem] leading-none text-current-gradient">
              404
            </p>
            <p className="mt-2 text-body-sm text-ink-muted">
              The current doesn&apos;t flow here.
            </p>
            <Link href="/channel/1" className={cn(primary, "mt-4")}>
              Launch Dapp
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}