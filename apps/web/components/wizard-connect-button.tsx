"use client";

import { useState } from "react";
import { LogOut, Wallet } from "lucide-react";
import Button, { ButtonSize } from "./ui/button";
import Dialog from "./ui/dialog";
import { useToast } from "./ui/toast";
import WizardConnect from "./wizard-connect";
import { useWallet } from "./wallet-provider";

export default function WizardConnectButton({
  size = "sm",
  label = "Connect wallet",
  className,
}: {
  size?: ButtonSize;
  label?: string;
  className?: string;
}) {
  const wallet = useWallet();
  const [open, setOpen] = useState(false);
  const toast = useToast();

  return (
    <>
      <Button
        size={size}
        onClick={() => setOpen(true)}
        className={className}
      >
        <Wallet className="h-4 w-4" />
        {wallet.connected ? "Wallet connected" : label}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={wallet.connected ? "Wallet" : "Connect wallet"}
        description="WizardConnect"
      >
        {wallet.connected ? (
          <div className="space-y-4">
            <p className="text-body-sm text-ink-muted">
              {wallet.walletName
                ? `Connected to ${wallet.walletName}.`
                : "Wallet connected via WizardConnect."}{" "}
              Addresses are derived on demand — there is no single address to
              copy here.
            </p>
            {wallet.address && (
              <code className="block truncate rounded-md border border-border bg-paper px-2 py-1.5 font-mono text-body-sm text-ink">
                {wallet.address}
              </code>
            )}
            <Button
              variant="secondary"
              onClick={() => {
                void wallet.disconnect().then(() => {
                  setOpen(false);
                  toast("Wallet disconnected", "info");
                });
              }}
            >
              <LogOut className="h-4 w-4" />
              Disconnect
            </Button>
          </div>
        ) : (
          <WizardConnect
            onConnected={() => {
              toast("Wallet connected");
              setOpen(false);
            }}
          />
        )}
      </Dialog>
    </>
  );
}
