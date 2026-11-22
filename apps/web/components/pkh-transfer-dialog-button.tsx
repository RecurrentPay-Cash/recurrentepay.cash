"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import Button, { ButtonSize, ButtonVariant } from "./ui/button";
import Dialog from "./ui/dialog";
import PkhTransferPreview from "./pkh-transfer-preview";

export default function PkhTransferDialogButton({
  currentPkh,
  size = "sm",
  variant = "secondary",
  label = "Transfer",
}: {
  currentPkh: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [signing, setSigning] = useState(false);
  const [done, setDone] = useState(false);
  const [attempted, setAttempted] = useState(false);

  const trimmed = address.trim();
  const valid =
    /^(bitcoincash|bchtest):[a-z0-9]{20,}$/i.test(trimmed) &&
    trimmed !== currentPkh;
  const error =
    attempted && !valid
      ? trimmed === currentPkh
        ? "That's already the current address."
        : "Enter a valid BCH address."
      : undefined;
  const canTransfer = valid && confirmed;

  function reset() {
    setOpen(false);
    setTimeout(() => {
      setAddress("");
      setConfirmed(false);
      setSigning(false);
      setDone(false);
      setAttempted(false);
    }, 200);
  }

  function transfer() {
    setAttempted(true);
    if (!canTransfer) return;
    setSigning(true);
    // Demo only: a real app waits for the WizardConnect callback.
    setTimeout(() => {
      setSigning(false);
      setDone(true);
    }, 1200);
  }

  return (
    <>
      <Button size={size} variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={reset}
        title="Transfer subscription"
        description="Change the refund/payout pkh"
      >
        {done ? (
          <div className="space-y-3 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-green-600 dark:text-green-300" />
            <h3 className="text-title text-ink">Control transferred</h3>
            <p className="text-body-sm text-ink-muted">
              The new address now controls refunds, cancel, and future payments.
            </p>
            <code className="block truncate rounded-md border border-border bg-paper px-2 py-1.5 font-mono text-body-sm text-ink">
              {trimmed}
            </code>
            <Button onClick={reset}>Done</Button>
          </div>
        ) : (
          <PkhTransferPreview
            currentPkh={currentPkh}
            address={address}
            onAddressChange={(value) => {
              setAddress(value);
              setAttempted(false);
            }}
            confirmed={confirmed}
            onConfirmChange={setConfirmed}
            error={error}
            signing={signing}
            canTransfer={canTransfer}
            onTransfer={transfer}
            onNotNow={reset}
          />
        )}
      </Dialog>
    </>
  );
}