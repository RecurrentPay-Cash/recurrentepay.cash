"use client";

import { useState } from "react";
import Button, { ButtonSize, ButtonVariant } from "./ui/button";
import Dialog from "./ui/dialog";
import CancelCard, { CancelRole, Refund } from "./cancel-card";
import { UnitKey } from "@/lib/units";

/** A "Cancel" button that opens the cancel card for the current role. */
export default function CancelDialogButton({
  role,
  title,
  amountMinor,
  unit,
  periodDays,
  boundaryLabel,
  boundaryInLabel,
  refund,
  variant = "secondary",
  size = "sm",
  label = "Cancel",
}: {
  role: CancelRole;
  title: string;
  amountMinor: bigint | number | string;
  unit: UnitKey;
  periodDays: number;
  boundaryLabel: string;
  boundaryInLabel?: string;
  refund?: Refund;
  variant?: ButtonVariant;
  size?: ButtonSize;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  // UI-only: the txserver owns the real schedule. This just previews the pending state.
  const [scheduled, setScheduled] = useState(false);

  return (
    <>
      <Button size={size} variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Cancel subscription"
        description={`${title} · as ${role}`}
      >
        <CancelCard
          role={role}
          title={title}
          amountMinor={amountMinor}
          unit={unit}
          periodDays={periodDays}
          boundaryLabel={boundaryLabel}
          boundaryInLabel={boundaryInLabel}
          refund={refund}
          pending={scheduled ? { boundaryLabel } : undefined}
          onSchedule={() => setScheduled(true)}
          onNotNow={() => setOpen(false)}
          onRevoke={() => setScheduled(false)}
        />
      </Dialog>
    </>
  );
}