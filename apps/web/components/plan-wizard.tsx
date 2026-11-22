"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import Button from "./ui/button";
import Card from "./ui/card";
import Amount from "./ui/amount";
import { Field, Input, Textarea } from "./ui/field";
import PeriodField from "./period-field";
import { cn } from "@/lib/cn";
import {
  PeriodUnit,
  humanizePeriod,
  isValidPeriod,
  MIN_MINUTES,
} from "@/lib/period";
import { UnitKey, parseToMinor } from "@/lib/units";

type AssetKind = "oracle" | "token";
type OracleUnit = "USD" | "XAU";
type TokenUnit = "PUSD" | "MUSD";
type Step = "terms" | "preview" | "done";

const STEPS: { id: Exclude<Step, "done">; label: string }[] = [
  { id: "terms", label: "Terms" },
  { id: "preview", label: "Preview" },
];

function Choice({
  active,
  onClick,
  title,
  description,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  description: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-lg border p-3 text-left transition-colors",
        active
          ? "border-cyan-500 bg-cyan-50 dark:bg-cyan-900/30"
          : "border-border bg-paper hover:bg-paper-muted",
      )}
      aria-pressed={active}
    >
      <span className="block text-body font-medium text-ink">{title}</span>
      <span className="mt-0.5 block text-body-sm text-ink-muted">
        {description}
      </span>
    </button>
  );
}

/**
 * Supportee plan creation — an off-chain template. No wallet, no signing.
 */
export default function PlanWizard({
  periodUnits = ["days"],
  onCreated,
}: {
  periodUnits?: PeriodUnit[];
  onCreated?: (plan: {
    title: string;
    description?: string;
    amountMinor: string;
    unit: UnitKey;
    periodValue: number;
    periodUnit: PeriodUnit;
  }) => void;
}) {
  const [step, setStep] = useState<Step>("terms");
  const [planName, setPlanName] = useState("Pro plan");
  const [description, setDescription] = useState("");
  const [assetKind, setAssetKind] = useState<AssetKind>("oracle");
  const [oracleUnit, setOracleUnit] = useState<OracleUnit>("USD");
  const [tokenUnit, setTokenUnit] = useState<TokenUnit>("PUSD");
  const [amountInput, setAmountInput] = useState("10.00");
  const [periodValue, setPeriodValue] = useState(30);
  const [periodUnit, setPeriodUnit] = useState<PeriodUnit>(
    periodUnits.includes("days") ? "days" : periodUnits[0],
  );

  const displayUnit: UnitKey = assetKind === "oracle" ? oracleUnit : tokenUnit;
  const amountMinor = parseToMinor(amountInput, displayUnit);
  const periodOk = isValidPeriod(periodValue, periodUnit);
  const termsOk = amountMinor > 0n && periodOk && planName.trim().length > 0;

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  return (
    <div className="space-y-6">
      {step !== "done" && (
        <ol className="flex flex-wrap items-center gap-2">
          {STEPS.map((s, i) => {
            const active = s.id === step;
            const done = i < stepIndex;
            return (
              <li key={s.id}>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-label",
                    active
                      ? "bg-cyan-500 text-on-accent"
                      : done
                        ? "bg-paper-muted text-ink"
                        : "text-ink-subtle",
                  )}
                >
                  <span className="font-semibold">{i + 1}</span>
                  {s.label}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {step === "terms" && (
        <Card className="space-y-5 p-6">
          <Field label="Plan name" required>
            {(props) => (
              <Input
                {...props}
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="Pro plan"
              />
            )}
          </Field>
          <Field label="Description & benefits" hint="One benefit per line.">
            {(props) => (
              <Textarea
                {...props}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={"What this plan includes\n— Benefit one\n— Benefit two"}
              />
            )}
          </Field>

          <div>
            <h3 className="text-title text-ink">Payment terms</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Choice
                active={assetKind === "oracle"}
                onClick={() => setAssetKind("oracle")}
                title="Oracle (BCH)"
                description="Pay in BCH, denominated in an underlying unit (USD, XAU)."
              />
              <Choice
                active={assetKind === "token"}
                onClick={() => setAssetKind("token")}
                title="Token (PUSD/MUSD)"
                description="Pay in a stablecoin; terms are in the token unit."
              />
            </div>
          </div>

          <div className="sm:max-w-xs">
            {assetKind === "oracle" ? (
              <Field label="Denominated in">
                {(props) => (
                  <select
                    {...props}
                    value={oracleUnit}
                    onChange={(e) => setOracleUnit(e.target.value as OracleUnit)}
                    className="h-10 w-full rounded-md border border-border bg-paper px-3 text-body text-ink focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-focus/50"
                  >
                    <option value="USD">USD</option>
                    <option value="XAU">XAU (gold)</option>
                  </select>
                )}
              </Field>
            ) : (
              <Field label="Token">
                {(props) => (
                  <select
                    {...props}
                    value={tokenUnit}
                    onChange={(e) => setTokenUnit(e.target.value as TokenUnit)}
                    className="h-10 w-full rounded-md border border-border bg-paper px-3 text-body text-ink focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-focus/50"
                  >
                    <option value="PUSD">PUSD</option>
                    <option value="MUSD">MUSD</option>
                  </select>
                )}
              </Field>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Amount per period"
              hint={assetKind === "oracle" ? "Settled in BCH via oracle." : undefined}
            >
              {(props) => (
                <div className="flex items-center gap-2">
                  <Input
                    {...props}
                    inputMode="decimal"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                  />
                  <span className="text-body-sm text-ink-muted">
                    {displayUnit}
                  </span>
                </div>
              )}
            </Field>

            <div className="flex flex-col gap-1.5">
              <span className="text-label text-ink-muted">Period</span>
              <PeriodField
                value={periodValue}
                unit={periodUnit}
                units={periodUnits}
                invalid={!periodOk}
                onValueChange={setPeriodValue}
                onUnitChange={setPeriodUnit}
              />
              {!periodOk && (
                <p className="text-body-sm text-danger">
                  {periodUnit === "minutes"
                    ? `Minimum ${MIN_MINUTES} minutes.`
                    : "Enter a positive period."}
                </p>
              )}
            </div>
          </div>

          {amountMinor > 0n && amountMinor < 100n && (
            <div
              className="flex gap-2 rounded-lg border border-warning/40 p-3 text-body-sm text-ink"
              style={{ backgroundColor: "var(--color-warning-bg)" }}
              role="note"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
              <span>
                <strong>Small amount.</strong> The 1-unit minimum fee per period
                makes the effective fee much higher on small subscriptions (for
                2-decimal tokens, under 1.00). Consider a larger amount paired
                with a proportionally longer period — same value over time, fewer
                payments, lower fee overhead.
              </span>
            </div>
          )}

          <div className="flex justify-end">
            <Button disabled={!termsOk} onClick={() => setStep("preview")}>
              Continue
            </Button>
          </div>
        </Card>
      )}

      {step === "preview" && (
        <Card className="space-y-4 p-6">
          <h3 className="text-title text-ink">Preview</h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-body-sm">
            <dt className="text-ink-muted">Plan</dt>
            <dd className="text-right text-ink">{planName}</dd>
            {description && (
              <>
                <dt className="text-ink-muted">Description</dt>
                <dd className="text-right text-ink">{description}</dd>
              </>
            )}
            <dt className="text-ink-muted">Denomination</dt>
            <dd className="text-right text-ink">
              {assetKind === "oracle"
                ? `Oracle · ${oracleUnit} (settled in BCH)`
                : `Token · ${tokenUnit}`}
            </dd>
            <dt className="text-ink-muted">Amount</dt>
            <dd className="text-right text-ink">
              <Amount minor={amountMinor} unit={displayUnit} /> /{" "}
              {humanizePeriod(periodValue, periodUnit)}
            </dd>
          </dl>

          <p className="rounded-lg border border-border bg-paper-muted p-3 text-body-sm text-ink-muted">
            A plan is an <strong className="text-ink">off-chain template</strong>. Creating
            it does not touch the chain and needs no wallet signature. Terms only
            become on-chain when a supporter subscribes.
          </p>

          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep("terms")}>
              Back
            </Button>
            <Button
              onClick={() => {
                onCreated?.({
                  title: planName,
                  description: description || undefined,
                  amountMinor: amountMinor.toString(),
                  unit: displayUnit,
                  periodValue,
                  periodUnit,
                });
                setStep("done");
              }}
            >
              Create plan
            </Button>
          </div>
        </Card>
      )}

      {step === "done" && (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <CheckCircle2 className="h-10 w-10 text-green-600 dark:text-green-300" />
          <h3 className="text-title text-ink">Plan created</h3>
          <p className="max-w-sm text-body-sm text-ink-muted">
            Supporters can now subscribe to it. The plan is off-chain metadata; it
            never becomes on-chain until someone subscribes.
          </p>
          <div className="mt-2 flex gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setStep("terms");
                setPlanName("Pro plan");
                setDescription("");
              }}
            >
              Create another
            </Button>
            <Link
              href="/dashboard?role=supportees"
              className="inline-flex h-10 items-center rounded-md bg-cyan-500 px-4 text-body font-medium text-on-accent transition-colors hover:bg-cyan-600"
            >
              View dashboard
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}