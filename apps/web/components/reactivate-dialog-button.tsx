"use client";

import { useState } from "react";
import Button, { ButtonSize } from "./ui/button";
import Dialog from "./ui/dialog";
import ReactivatePreview, { MoneyValue } from "./reactivate-preview";
import { UnitKey } from "@/lib/units";

/** A Reactivate button that opens the preview; only meaningful on paused subs. */
export default function ReactivateDialogButton({
  title,
  amountMinor,
  unit,
  periodLabel,
  pausedPeriods,
  payout,
  freshPeriodMinor,
  settleUnit,
  settlementPerPeriodMinor,
  fee,
  feeNote,
  size = "sm",
  label = "Reactivate",
}: {
  title: string;
  amountMinor: bigint | number | string;
  unit: UnitKey;
  periodLabel: string;
  pausedPeriods: number;
  payout: MoneyValue;
  freshPeriodMinor?: bigint | number | string;
  settleUnit?: UnitKey;
  settlementPerPeriodMinor?: bigint | number | string;
  fee?: MoneyValue;
  feeNote?: string;
  size?: ButtonSize;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [signing, setSigning] = useState(false);
  const [periods, setPeriods] = useState(1);

  return (
    <>
      <Button size={size} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Reactivate subscription"
        description={`${title} · as supporter`}
      >
        <ReactivatePreview
          title={title}
          amountMinor={amountMinor}
          unit={unit}
          periodLabel={periodLabel}
          pausedPeriods={pausedPeriods}
          payout={payout}
          freshPeriodMinor={freshPeriodMinor}
          settleUnit={settleUnit}
          settlementPerPeriodMinor={settlementPerPeriodMinor}
          periodsToFund={periods}
          onPeriodsChange={setPeriods}
          fee={fee}
          feeNote={feeNote}
          signing={signing}
          onReactivate={() => {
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