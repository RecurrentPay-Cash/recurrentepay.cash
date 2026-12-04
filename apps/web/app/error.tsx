"use client";

import { useEffect } from "react";
import Link from "next/link";
import ErrorState from "@/components/error-state";

const primary =
  "inline-flex h-10 items-center rounded-md bg-cyan-500 px-4 text-body font-medium text-on-accent transition-colors hover:bg-cyan-600";
const secondary =
  "inline-flex h-10 items-center rounded-md border border-border bg-paper px-4 text-body font-medium text-ink transition-colors hover:bg-paper-muted";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <Link href="/" className="flex w-fit items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/recurrentpay-cash-iso.svg"
          width={36}
          height={36}
          alt=""
        />
        <span className="font-display text-title text-current-gradient">
          RecurrentPay.Cash
        </span>
      </Link>

      <ErrorState
        title="Something went wrong"
        description="The page couldn't load. This is usually temporary — try again, or head back home."
        reference={error.digest}
        actions={
          <>
            <button type="button" onClick={() => reset()} className={primary}>
              Try again
            </button>
            <Link href="/" className={secondary}>
              Home
            </Link>
            <Link href="/dashboard" className={secondary}>
              Dashboard
            </Link>
            <Link href="/docs" className={secondary}>
              Docs
            </Link>
          </>
        }
      />
    </main>
  );
}