import { Receipt } from "lucide-react";
import Card from "./ui/card";
import Amount from "./ui/amount";
import { UnitKey } from "@/lib/units";

export default function ReceiptCard({
  id,
  snapshotAmountMinor,
  unit,
  periodLabel,
}: {
  id: string;
  snapshotAmountMinor: string;
  unit: UnitKey;
  periodLabel: string;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-title text-ink">
        <Receipt className="h-5 w-5 text-cyan-700 dark:text-cyan-200" />
        Receipt
      </div>
      <p className="mt-2 text-body-sm text-ink-muted">
        Snapshot at creation — the live values are shown above.
      </p>
      <div className="mt-3 rounded-lg border border-border bg-paper-muted p-3 text-body-sm">
        <p className="font-mono text-ink-subtle">#{id}</p>
        <p className="mt-1 text-ink">
          <Amount minor={snapshotAmountMinor} unit={unit} /> / {periodLabel}
        </p>
      </div>
      <p className="mt-2 text-body-sm text-ink-subtle">
        A receipt is a snapshot; live values come from the subscription.
      </p>
    </Card>
  );
}