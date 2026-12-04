"use client";

import { useState } from "react";
import Button from "./ui/button";
import Dialog from "./ui/dialog";
import SubscribeWizard, { PlanSummary } from "./subscribe-wizard";

export default function SubscribeDialogButton({
  plan,
  label = "Subscribe",
  initiallyConnected,
}: {
  plan: PlanSummary;
  label?: string;
  initiallyConnected?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Subscribe"
        description={plan.title}
        size="lg"
      >
        <SubscribeWizard plan={plan} initiallyConnected={initiallyConnected} />
      </Dialog>
    </>
  );
}