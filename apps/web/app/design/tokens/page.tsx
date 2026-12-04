import type { Metadata } from "next";
/**
 * Design language preview — scaffold only.
 *
 * Renders the tokens from DESIGN.md so the palette, type, radius, and state
 * colors can be verified. Not a product surface.
 */

import ThemeToggle from "@/app/theme-toggle";

const swatches: { name: string; value: string }[] = [
  { name: "green-500", value: "#0AC18E" },
  { name: "green-600", value: "#08A87B" },
  { name: "cyan-400", value: "#00E5E6" },
  { name: "cyan-300", value: "#32FFFF" },
  { name: "ink", value: "#0B0F0E" },
  { name: "ink-muted", value: "#4B5563" },
  { name: "paper-muted", value: "#F6F8F8" },
  { name: "border", value: "#E5E9E8" },
  { name: "warning", value: "#F5A524" },
  { name: "danger", value: "#E5484D" },
];

const radii = [
  { name: "sm", className: "rounded-sm" },
  { name: "md", className: "rounded-md" },
  { name: "lg", className: "rounded-lg" },
  { name: "xl", className: "rounded-xl" },
  { name: "pill", className: "rounded-pill" },
];

export default function TokensPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <a href="/design" className="text-body-sm text-link hover:underline">
        ← Components
      </a>
      <header className="mt-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/recurrentpay-cash-iso.svg"
            alt="RecurrentPay.Cash"
            width={56}
            height={56}
          />
          <div>
            <h1 className="font-display text-display text-current-gradient">
              RecurrentPay.Cash
            </h1>
            <p className="text-body text-ink-muted">
              Recurring stable-value payments, settled in BCH or stablecoins.
            </p>
          </div>
        </div>
        <ThemeToggle />
      </header>

      <p className="mt-8 inline-block rounded-pill border border-border bg-paper px-3 py-1 text-label text-ink-muted">
        Design language preview — scaffold only, not a product surface
      </p>

      <section className="mt-12">
        <h2 className="text-headline text-ink">Colors</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {swatches.map((s) => (
            <div key={s.name} className="rounded-lg border border-border bg-paper p-2">
              <div
                className="h-16 w-full rounded-md ring-1 ring-inset ring-black/10 dark:ring-white/10"
                style={{ backgroundColor: s.value }}
              />
              <p className="mt-2 text-label text-ink">{s.name}</p>
              <p className="text-body-sm tabular-nums text-ink-muted">{s.value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-headline text-ink">Typography</h2>
        <div className="mt-4 space-y-3">
          <p className="font-display text-display text-ink">Display / headline voice</p>
          <p className="text-headline text-ink">Headline — section title</p>
          <p className="text-title text-ink">Title — card and plan name</p>
          <p className="max-w-prose text-body text-ink-muted">
            Body copy sets descriptions, help text, and disclosures. Keep it
            legible and calm; the color current does the emphasis.
          </p>
          <p className="text-label uppercase text-ink-subtle">Label / caption</p>
          <p className="tabular-nums text-body text-ink">
            0.00 BCH &nbsp;·&nbsp; 12.50 PUSD &nbsp;·&nbsp; 1,234.56
          </p>
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-headline text-ink">Shapes</h2>
        <div className="mt-4 flex flex-wrap gap-4">
          {radii.map((r) => (
            <div
              key={r.name}
              className={`flex h-20 w-20 items-center justify-center border border-border bg-paper text-label text-ink-muted ${r.className}`}
            >
              {r.name}
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-headline text-ink">State</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <span className="rounded-pill bg-green-50 px-3 py-1 text-label text-green-800 dark:bg-green-900/40 dark:text-green-200">
            Active
          </span>
          <span
            className="rounded-pill px-3 py-1 text-label text-[#8a5a00] dark:text-[#f5c66b]"
            style={{ backgroundColor: "var(--color-warning-bg)" }}
          >
            Paused
          </span>
          <span className="rounded-pill border border-border bg-paper px-3 py-1 text-label text-ink-muted">
            Canceled
          </span>
        </div>
        <p className="mt-2 text-body-sm text-ink-muted">
          State is always label + color, never color alone.
        </p>
      </section>
    </main>
  );
}

export const metadata: Metadata = { title: "Design tokens" };
