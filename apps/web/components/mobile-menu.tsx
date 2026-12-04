"use client";

import { useState } from "react";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/cn";

/** Mobile hamburger menu. The panel closes after any item is clicked. */
export default function MobileMenu({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className={cn("relative md:hidden", className)}>
      <button
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="inline-flex h-9 w-9 items-center justify-center rounded-pill border border-border bg-paper-muted text-ink-muted hover:text-ink"
      >
        {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
      </button>

      {open && (
        <div
          className="absolute right-0 top-11 z-20 w-64 rounded-xl border border-border bg-paper p-3 shadow-lg"
          onClick={(event) => {
            // Close only after following a link; keep the panel mounted for
            // controls that open their own overlays (wallet connect, theme).
            if ((event.target as HTMLElement).closest("a")) setOpen(false);
          }}
        >
          <div className="flex flex-col gap-1">{children}</div>
        </div>
      )}
    </div>
  );
}