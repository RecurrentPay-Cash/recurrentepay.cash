"use client";

import { useState } from "react";
import Button, { ButtonSize } from "./ui/button";
import Dialog from "./ui/dialog";
import FundPreview from "./fund-preview";
import { UnitKey } from "@/lib/units";
import type { MoneyValue } from "@/lib/money";

const toBig = (value: bigint | number | string): bigint =>
  typeof value === "bigint" ? value : BigInt(String(value ?? "0"));

export default function FundDialogButton({
  title,
  amountMinor,
  unit,
  periodLabel,
  settleUnit,
  settlementPerPeriodMinor,
  currentCoverage,
  currentBalance,
  straysAbsorbed,
  foreignTokensReturned,
  wrongAsset,
  size = "sm",
  label = "Top up",
}: {
  title: string;
  amountMinor: bigint | number | string;
  unit: UnitKey;
  periodLabel: string;
  settleUnit: UnitKey;
  settlementPerPeriodMinor: bigint | number | string;
  currentCoverage: number;
  currentBalance?: MoneyValue;
  straysAbsorbed?: MoneyValue;
  foreignTokensReturned?: number;
  wrongAsset?: boolean;
  size?: ButtonSize;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [periods, setPeriods] = useState(1);
  const [signing, setSigning] = useState(false);

  const periodsBig = BigInt(periods);
  const settleMinor = toBig(settlementPerPeriodMinor) * periodsBig;
  const equivalent =
    settleUnit !== unit
      ? { minor: (toBig(amountMinor) * periodsBig).toString(), unit }
      : undefined;
  const costSettlement: MoneyValue = {
    minor: settleMinor.toString(),
    unit: settleUnit,
    equivalent,
  };

  return (
    <>
      <Button size={size} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Top up"
        description={`${title} · as supporter`}
      >
        <FundPreview
          title={title}
          amountMinor={amountMinor}
          unit={unit}
          periodLabel={periodLabel}
          settleUnit={settleUnit}
          periodsToAdd={periods}
          onPeriodsChange={setPeriods}
          currentCoverage={currentCoverage}
          costSettlement={costSettlement}
          currentBalance={currentBalance}
          straysAbsorbed={straysAbsorbed}
          foreignTokensReturned={foreignTokensReturned}
          wrongAsset={wrongAsset}
          signing={signing}
          onFund={() => {
            setSigning(true);
            // Demo only: a real app waits for the WizardConnect callback.
            setTimeout(() => {
              setSigning(false);
              setOpen(false);
            }, 1200);
          }}
          onNotNow={() => setOpen(false)}
        />
      </Dialog>
    </>
  );
}