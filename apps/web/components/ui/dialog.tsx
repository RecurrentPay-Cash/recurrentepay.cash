"use client";

import { ReactNode, useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Modal built on the native <dialog> element, which gives us focus trapping,
 * Escape-to-close, and the top layer for free.
 */
export default function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "md" | "lg";
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={cn(
        size === "lg"
          ? "w-[min(42rem,calc(100vw-2rem))]"
          : "w-[min(28rem,calc(100vw-2rem))]",
        "m-auto max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl border border-border bg-paper p-6 text-ink shadow-lg",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          {title && <h2 className="text-headline text-ink">{title}</h2>}
          {description && (
            <p className="mt-1 text-body-sm text-ink-muted">{description}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="rounded-md p-1 text-ink-muted hover:bg-paper-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {children && <div className="mt-4">{children}</div>}
      {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
    </dialog>
  );
}