import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import Card from "./ui/card";
import { cn } from "@/lib/cn";

const STEPS = [
  {
    id: "wallet",
    title: "Connect a wallet",
    description: "WizardConnect keeps self-custody; the wallet signs the on-chain setup.",
    done: true,
    href: "/settings",
    action: "Manage wallet",
  },
  {
    id: "channel",
    title: "Create your channel and first plan",
    description: "Plans are off-chain templates — amount, period, and benefits. No wallet needed.",
    done: false,
    href: "/channel/1/manage",
    action: "Open manage",
  },
  {
    id: "share",
    title: "Share a plan link",
    description: "One link opens the subscribe wizard pre-filled with the plan's terms.",
    done: false,
    href: "/channel/1/manage",
    action: "Get link",
  },
  {
    id: "subscriber",
    title: "Get your first subscriber",
    description: "When they fund the escrow, the txserver pays you each period.",
    done: false,
    href: "/channel/1",
    action: "View channel",
  },
] as const;

/** First-run checklist for a new supportee. */
export default function FirstRunChecklist({
  channelId,
  className,
}: {
  channelId: string;
  className?: string;
}) {
  const doneCount = STEPS.filter((step) => step.done).length;

  return (
    <Card className={cn("p-5", className)}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-title text-ink">Get started</h2>
          <p className="mt-0.5 text-body-sm text-ink-muted">
            Four steps from an empty channel to your first paid period.
          </p>
        </div>
        <p className="text-label uppercase text-ink-subtle">
          {doneCount} of {STEPS.length} complete
        </p>
      </div>

      <div
        className="mt-3 h-1.5 w-full overflow-hidden rounded-pill bg-paper-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={STEPS.length}
        aria-valuenow={doneCount}
        aria-label="Onboarding progress"
      >
        <div
          className="h-full rounded-pill bg-current-gradient transition-[width]"
          style={{ width: `${(doneCount / STEPS.length) * 100}%` }}
        />
      </div>

      <ol className="mt-4 space-y-3">
        {STEPS.map((step) => {
          const Icon = step.done ? CheckCircle2 : Circle;
          const href = step.href.replace("/channel/1", `/channel/${channelId}`);
          return (
            <li key={step.id} className="flex items-start gap-3">
              <Icon
                className={cn(
                  "mt-0.5 h-5 w-5 shrink-0",
                  step.done
                    ? "text-green-600 dark:text-green-300"
                    : "text-ink-subtle",
                )}
              />
              <div className="min-w-0 flex-1">
                <p className={cn("text-body", step.done ? "text-ink-muted" : "text-ink font-medium")}>
                  {step.title}
                </p>
                <p className="text-body-sm text-ink-muted">{step.description}</p>
              </div>
              {!step.done && (
                <Link
                  href={href}
                  className="shrink-0 text-body-sm text-link hover:underline"
                >
                  {step.action} →
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}