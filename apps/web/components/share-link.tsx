"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import Button from "./ui/button";
import { Input } from "./ui/field";
import { useToast } from "./ui/toast";

export default function ShareLink({
  url,
  label = "Copy link",
}: {
  url: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  async function copy() {
    const absolute =
      typeof window !== "undefined"
        ? new URL(url, window.location.origin).toString()
        : url;
    try {
      await navigator.clipboard.writeText(absolute);
      setCopied(true);
      toast("Link copied to clipboard");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable — the field is still selectable.
      toast("Couldn't copy — select the link manually", "warning");
    }
  }

  return (
    <div className="flex items-center gap-2">
      <Input
        readOnly
        value={url}
        onFocus={(event) => event.currentTarget.select()}
        className="font-mono text-body-sm"
      />
      <Button
        size="sm"
        variant="secondary"
        onClick={copy}
        className="whitespace-nowrap"
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        {copied ? "Copied" : label}
      </Button>
    </div>
  );
}