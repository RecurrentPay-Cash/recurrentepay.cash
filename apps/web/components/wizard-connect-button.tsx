"use client";

import { useState } from "react";
import { Wallet } from "lucide-react";
import Button, { ButtonSize } from "./ui/button";
import Dialog from "./ui/dialog";
import { useToast } from "./ui/toast";
import WizardConnect from "./wizard-connect";

export default function WizardConnectButton({
  size = "sm",
  label = "Connect wallet",
  className,
}: {
  size?: ButtonSize;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [connected, setConnected] = useState(false);
  const toast = useToast();

  return (
    <>
      <Button
        size={size}
        onClick={() => setOpen(true)}
        className={className}
      >
        <Wallet className="h-4 w-4" />
        {connected ? "Wallet connected" : label}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Connect wallet"
        description="WizardConnect"
      >
        <WizardConnect
          status={connected ? "connected" : "waiting"}
          address={connected ? "bchtest:q…demo" : undefined}
          onConnected={() => {
            setConnected(true);
            setOpen(false);
            toast("Wallet connected");
          }}
        />
      </Dialog>
    </>
  );
}