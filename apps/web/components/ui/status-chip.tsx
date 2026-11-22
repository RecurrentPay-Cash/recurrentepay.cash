import { cn } from "@/lib/cn";

export type SubscriptionStatus = "active" | "paused" | "canceled";

const styles: Record<SubscriptionStatus, string> = {
  active: "bg-green-50 text-green-800 dark:bg-green-900/40 dark:text-green-200",
  paused: "text-[#8a5a00] dark:text-[#f5c66b]",
  canceled: "border border-border bg-paper text-ink-muted",
};

const backgrounds: Partial<Record<SubscriptionStatus, string>> = {
  paused: "var(--color-warning-bg)",
};

const labels: Record<SubscriptionStatus, string> = {
  active: "Active",
  paused: "Paused",
  canceled: "Canceled",
};

export default function StatusChip({
  status,
  label,
  className,
}: {
  status: SubscriptionStatus;
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-pill px-3 py-1 text-label",
        styles[status],
        className,
      )}
      style={
        backgrounds[status]
          ? { backgroundColor: backgrounds[status] }
          : undefined
      }
    >
      {label ?? labels[status]}
    </span>
  );
}