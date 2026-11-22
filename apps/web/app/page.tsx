import Link from "next/link";
import {
  ArrowRight,
  Check,
  Clock,
  Globe,
  Repeat,
  ShieldCheck,
} from "lucide-react";
import Card from "@/components/ui/card";
import Amount from "@/components/ui/amount";
import StatusChip from "@/components/ui/status-chip";
import ThemeToggle from "./theme-toggle";
import MobileMenu from "@/components/mobile-menu";
import SiteFooter from "@/components/site-footer";
import { cn } from "@/lib/cn";

const btn =
  "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors";

const features = [
  {
    icon: ShieldCheck,
    title: "Self-custody",
    body: "Payments land in the creator's wallet. The platform never holds the funds.",
  },
  {
    icon: Repeat,
    title: "Stable value",
    body: "USD- or XAU-denominated BCH plans, or stablecoin plans — one asset per subscription.",
  },
  {
    icon: Clock,
    title: "Automatic pulls",
    body: "The txserver settles each period; no claim step, no manual reminders.",
  },
  {
    icon: Globe,
    title: "Borderless",
    body: "On-chain settlement in seconds, with no banks in the middle.",
  },
];

const steps = [
  {
    title: "Create a plan",
    body: "A supportee publishes an off-chain plan — amount, period, benefits. No wallet needed.",
  },
  {
    title: "Subscribe",
    body: "A supporter connects a WizardConnect wallet, previews the terms, and signs.",
  },
  {
    title: "Automatic pulls",
    body: "Each period the txserver builds the pull; the covenant pays the supportee.",
  },
];

const checks = ["No custodians", "Cancel at the boundary", "USD, XAU or stablecoins"];

export default function HomePage() {
  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-border bg-canvas/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
          <Link href="/" className="flex items-center gap-2">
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

          <nav className="hidden items-center gap-3 md:flex">
            <Link
              href="#features"
              className="text-body-sm text-ink-muted hover:text-ink"
            >
              Features
            </Link>
            <Link
              href="#how"
              className="text-body-sm text-ink-muted hover:text-ink"
            >
              How it works
            </Link>
            <Link
              href="/docs"
              className="text-body-sm text-ink-muted hover:text-ink"
            >
              Docs
            </Link>
            <Link
              href="/login"
              className="text-body-sm text-ink-muted hover:text-ink"
            >
              Sign in
            </Link>
            <ThemeToggle />
            <Link
              href="/channel/1"
              className={cn(
                btn,
                "h-9 bg-cyan-500 px-3 text-body-sm text-on-accent hover:bg-cyan-600",
              )}
            >
              Launch Dapp
            </Link>
          </nav>

          <MobileMenu>
            <Link
              href="/channel/1"
              className={cn(
                btn,
                "h-10 w-full justify-center bg-cyan-500 px-4 text-body text-on-accent hover:bg-cyan-600",
              )}
            >
              Launch Dapp
            </Link>
            <div className="my-1 h-px bg-border" />
            <div className="flex flex-col">
              <Link
                href="#features"
                className="rounded-md px-3 py-2 text-body-sm text-ink-muted hover:bg-paper-muted hover:text-ink"
              >
                Features
              </Link>
              <Link
                href="#how"
                className="rounded-md px-3 py-2 text-body-sm text-ink-muted hover:bg-paper-muted hover:text-ink"
              >
                How it works
              </Link>
              <Link
                href="/docs"
                className="rounded-md px-3 py-2 text-body-sm text-ink-muted hover:bg-paper-muted hover:text-ink"
              >
                Docs
              </Link>
              <Link
                href="/login"
                className="rounded-md px-3 py-2 text-body-sm text-ink-muted hover:bg-paper-muted hover:text-ink"
              >
                Sign in
              </Link>
            </div>
            <div className="my-1 h-px bg-border" />
            <div className="flex items-center gap-2 px-1">
              <ThemeToggle />
            </div>
          </MobileMenu>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl gap-12 px-6 py-16 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="text-label text-ink-subtle">
              <span className="text-ink">
                RecurrentPay.Cash
              </span>
              <span className="mx-2">·</span>
              <span className="font-normal">
                recurring payments on Bitcoin Cash
              </span>
            </p>
            <h1 className="mt-4 font-display text-display text-ink">
              Subscriptions that pay themselves.
            </h1>
            <p className="mt-4 max-w-xl text-body text-ink-muted">
              Recurring stable-value payments, settled in BCH or stablecoins —
              self-custody, enforced on-chain, settled each period without a claim
              step.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/channel/1"
                className={cn(
                  btn,
                  "h-10 bg-cyan-500 px-4 text-body text-on-accent hover:bg-cyan-600",
                )}
              >
                Launch Dapp
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="#how"
                className={cn(
                  btn,
                  "h-10 border border-border bg-paper px-4 text-body text-ink hover:bg-paper-muted",
                )}
              >
                How it works
              </Link>
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-body-sm text-ink-muted">
              {checks.map((check) => (
                <li key={check} className="flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-green-600 dark:text-green-300" />
                  {check}
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-current-gradient rounded-2xl p-6 sm:p-10">
            <Card className="p-5 shadow-lg">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/brand/recurrentpay-cash-iso.svg"
                    width={36}
                    height={36}
                    alt=""
                  />
                  <div>
                    <p className="text-label uppercase text-ink-subtle">
                      Supporter
                    </p>
                    <h3 className="text-title text-ink">Pro plan</h3>
                  </div>
                </div>
                <StatusChip status="active" />
              </div>
              <div className="mt-4 flex items-baseline gap-1">
                <Amount minor="1000" unit="USD" className="text-headline text-ink" />
                <span className="text-body-sm text-ink-muted">/ 30 days</span>
              </div>
              <p className="mt-1 text-body-sm text-ink-muted">
                Next payment in 12 days
              </p>
              <div className="mt-4 rounded-md bg-paper-muted p-3 text-body-sm text-ink-muted">
                Paid automatically — no claim step.
              </div>
            </Card>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="font-display text-headline text-ink">Why RecurrentPay</h2>
          <p className="mt-1 max-w-2xl text-body text-ink-muted">
            Stable-value subscriptions without a custodian — the covenant enforces
            the terms; the txserver simply triggers the pull.
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <Card key={feature.title} className="p-5">
                  <span className="inline-flex rounded-md bg-cyan-50 p-2 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-200">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-3 text-title text-ink">{feature.title}</h3>
                  <p className="mt-1 text-body-sm text-ink-muted">
                    {feature.body}
                  </p>
                </Card>
              );
            })}
          </div>
        </section>

        <section id="how" className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="font-display text-headline text-ink">How it works</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {steps.map((step, index) => (
              <Card key={step.title} className="p-5">
                <span className="text-label uppercase text-cyan-700 dark:text-cyan-200">
                  Step {index + 1}
                </span>
                <h3 className="mt-2 text-title text-ink">{step.title}</h3>
                <p className="mt-1 text-body-sm text-ink-muted">{step.body}</p>
              </Card>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-20">
          <div className="bg-current-gradient rounded-2xl p-8 text-center sm:p-12">
            <h2 className="font-display text-headline text-on-accent">
              Start a subscription that runs itself.
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-body text-on-accent/80">
              Launch the dapp, pick a plan, and let the covenant handle the rest.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/channel/1"
                className={cn(
                  btn,
                  "h-10 bg-on-accent px-4 text-body text-white hover:bg-on-accent/90",
                )}
              >
                Launch Dapp
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className={cn(
                  btn,
                  "h-10 border border-on-accent/40 px-4 text-body text-on-accent hover:bg-on-accent/10",
                )}
              >
                Create account
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}