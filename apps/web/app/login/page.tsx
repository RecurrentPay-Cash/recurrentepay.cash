import type { Metadata } from "next";
import { Check } from "lucide-react";
import Navbar from "@/components/navbar";
import AuthForm from "@/components/auth-form";

const points = [
  "Self-custody — payments land in the creator's wallet; the platform never holds funds.",
  "Cancel at a period boundary, no lock-in.",
  "Borderless & low-cost — settles on-chain in seconds, with no banks in the middle.",
];

export default function LoginPage() {
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <section className="hidden lg:block">
            <div className="relative h-40 overflow-hidden rounded-xl bg-current-gradient" />
            <h1 className="mt-6 text-display text-ink">RecurrentPay.Cash</h1>
            <p className="mt-2 text-body text-ink-muted">
              Recurring stable-value payments, settled in BCH or stablecoins.
            </p>
            <ul className="mt-5 space-y-2 text-body-sm text-ink">
              {points.map((point) => (
                <li key={point} className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600 dark:text-green-300" />
                  {point}
                </li>
              ))}
            </ul>
          </section>

          <div className="mx-auto w-full max-w-md">
            <AuthForm />
          </div>
        </div>
      </main>
    </>
  );
}

export const metadata: Metadata = { title: "Sign in" };
