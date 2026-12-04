"use client";

import { useState } from "react";
import Button, { ButtonSize, ButtonVariant } from "./ui/button";
import Dialog from "./ui/dialog";
import WithdrawPreview from "./withdraw-preview";
import type { MoneyValue } from "./reactivate-preview";
import { UnitKey } from "@/lib/units";

export default function WithdrawDialogButton({
  title,
  amountMinor,
  unit,
  periodLabel,
  elapsedPeriods,
  reclaimable,
  size = "sm",
  variant = "secondary",
  label = "Withdraw",
}: {
  title: string;
  amountMinor: bigint | number | string;
  unit: UnitKey;
  periodLabel: string;
  elapsedPeriods: number;
  reclaimable: MoneyValue;
  size?: ButtonSize;
  variant?: ButtonVariant;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [signing, setSigning] = useState(false);

  return (
    <>
      <Button size={size} variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Withdraw"
        description={`${title} · as supporter`}
      >
        <WithdrawPreview
          title={title}
          amountMinor={amountMinor}
          unit={unit}
          periodLabel={periodLabel}
          elapsedPeriods={elapsedPeriods}
          reclaimable={reclaimable}
          signing={signing}
          onWithdraw={() => {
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