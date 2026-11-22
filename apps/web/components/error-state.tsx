import { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

export default function ErrorState({
  title,
  description,
  reference,
  actions,
}: {
  title: string;
  description: string;
  reference?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center justify-center px-6 py-20 text-center">
      <span
        className="rounded-xl p-3 text-danger"
        style={{ backgroundColor: "var(--color-danger-bg)" }}
      >
        <AlertTriangle className="h-8 w-8" />
      </span>
      <h1 className="mt-4 text-display text-ink">{title}</h1>
      <p className="mt-2 max-w-sm text-body text-ink-muted">{description}</p>
      {reference && (
        <p className="mt-2 text-body-sm text-ink-subtle">
          Reference: {reference}
        </p>
      )}
      {actions && (
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {actions}
        </div>
      )}
    </div>
  );
}