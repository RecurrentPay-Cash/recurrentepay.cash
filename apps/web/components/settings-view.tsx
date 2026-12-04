"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LogOut, Palette, Wallet } from "lucide-react";
import Card from "@/components/ui/card";
import Button from "@/components/ui/button";
import Switch from "@/components/ui/switch";
import WizardConnectButton from "@/components/wizard-connect-button";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

type Theme = "light" | "dark" | "system";
const THEMES: { id: Theme; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

export default function SettingsView() {
  const toast = useToast();
  const [theme, setTheme] = useState<Theme>("system");
  const [connected, setConnected] = useState(true);
  const [pullAlerts, setPullAlerts] = useState(true);
  const [proposalAlerts, setProposalAlerts] = useState(true);

  useEffect(() => {
    const stored = localStorage.getItem("theme");
    setTheme(stored === "dark" ? "dark" : stored === "light" ? "light" : "system");
  }, []);

  function applyTheme(next: Theme) {
    setTheme(next);
    const root = document.documentElement;
    if (next === "system") {
      try {
        localStorage.removeItem("theme");
      } catch {
        /* ignore */
      }
      const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      root.classList.toggle("dark", dark);
    } else {
      try {
        localStorage.setItem("theme", next);
      } catch {
        /* ignore */
      }
      root.classList.toggle("dark", next === "dark");
    }
    toast(`Appearance set to ${next}`);
  }

  function disconnect() {
    setConnected(false);
    toast("Wallet disconnected", "info");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-6 py-8">
      <header>
        <h1 className="text-display text-ink">Settings</h1>
        <p className="mt-1 text-body text-ink-muted">
          Wallet, alerts, and appearance. The wallet is the on-chain authority;
          account details manage off-chain channel data.
        </p>
        <p className="mt-2 text-body-sm text-ink-subtle">
          Local-only in the demo — preferences are not persisted server-side yet.
        </p>
      </header>

      <Card className="p-5">
        <div className="flex items-start gap-3">
          <span className="rounded-md bg-cyan-50 p-2 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-200">
            <Wallet className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-title text-ink">Wallet</h2>
            <p className="mt-0.5 text-body-sm text-ink-muted">
              {connected
                ? "Connected via WizardConnect."
                : "No wallet connected."}
            </p>
          </div>
        </div>

        {connected ? (
          <div className="mt-4 space-y-3">
            <p className="text-body-sm text-ink-muted">
              The wallet derives addresses on demand — there is no single
              address to copy here.
            </p>
            <div className="flex flex-wrap gap-2">
              <WizardConnectButton label="Reconnect" size="sm" />
              <Button size="sm" variant="secondary" onClick={disconnect}>
                <LogOut className="h-4 w-4" />
                Disconnect
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <p className="text-body-sm text-ink-muted">
              No wallet connected. Connect one to fund and manage subscriptions.
            </p>
            <div className="mt-3">
              <WizardConnectButton />
            </div>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="text-title text-ink">Notifications</h2>
        <p className="mt-0.5 text-body-sm text-ink-muted">
          In-app alerts. Email and webhooks are post-MVP.
        </p>
        <ul className="mt-4 divide-y divide-border">
          <li className="flex items-center justify-between gap-4 py-3">
            <div>
              <p className="text-body text-ink">Payments &amp; failures</p>
              <p className="text-body-sm text-ink-muted">
                Pull results, dunning, and buffer warnings.
              </p>
            </div>
            <Switch
              checked={pullAlerts}
              onCheckedChange={(next) => {
                setPullAlerts(next);
                toast(next ? "Payment alerts on" : "Payment alerts off", "info");
              }}
              label="Payments and failures alerts"
            />
          </li>
          <li className="flex items-center justify-between gap-4 py-3">
            <div>
              <p className="text-body text-ink">Proposals &amp; changes</p>
              <p className="text-body-sm text-ink-muted">
                Term changes, cancels, and auto-cancel warnings.
              </p>
            </div>
            <Switch
              checked={proposalAlerts}
              onCheckedChange={(next) => {
                setProposalAlerts(next);
                toast(next ? "Proposal alerts on" : "Proposal alerts off", "info");
              }}
              label="Proposal and change alerts"
            />
          </li>
        </ul>
        <p className="mt-3 text-body-sm text-ink-subtle">
          Per-subscription delivery (email/webhook) is post-MVP.
        </p>
      </Card>

      <Card className="p-5">
        <div className="flex items-start gap-3">
          <span className="rounded-md bg-paper-muted p-2 text-ink-muted">
            <Palette className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-title text-ink">Appearance</h2>
            <p className="mt-0.5 text-body-sm text-ink-muted">
              Theme applies to the whole app.
            </p>
          </div>
        </div>
        <div
          role="radiogroup"
          aria-label="Theme"
          className="mt-4 inline-flex gap-1 rounded-pill border border-border bg-paper p-1"
        >
          {THEMES.map((option) => {
            const selected = theme === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => applyTheme(option.id)}
                className={cn(
                  "rounded-pill px-3 py-1.5 text-body-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                  selected
                    ? "bg-cyan-500 text-on-accent"
                    : "text-ink-muted hover:text-ink",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-title text-ink">Account</h2>
        <p className="mt-0.5 text-body-sm text-ink-muted">
          Signed in as <span className="text-ink">demo@recurrentpay.cash</span>.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href="/login"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-paper px-3 text-body-sm font-medium text-ink hover:bg-paper-muted"
          >
            Sign out
          </Link>
          <Button variant="destructive" size="sm" disabled>
            Delete account
          </Button>
        </div>
        <p className="mt-2 text-body-sm text-ink-subtle">
          Account deletion and email changes are post-MVP. Signing out does not
          affect the on-chain subscription.
        </p>
      </Card>
    </div>
  );
}