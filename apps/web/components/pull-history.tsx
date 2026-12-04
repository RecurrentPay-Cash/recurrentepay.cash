import Card from "./ui/card";
import Amount from "./ui/amount";
import { UnitKey } from "@/lib/units";
import { cn } from "@/lib/cn";
import { ReceiptText } from "lucide-react";

export interface PullEntry {
  id: string;
  date: string;
  amountMinor: string;
  unit: UnitKey;
  settleMinor?: string;
  settleUnit?: UnitKey;
  txid: string;
  status?: "paid" | "failed" | "retrying";
}

const statusStyle: Record<string, string> = {
  paid: "text-green-800 dark:text-green-300",
  failed: "text-danger",
  retrying: "text-[#8a5a00] dark:text-[#f5c66b]",
};

export default function PullHistory({ pulls }: { pulls: PullEntry[] }) {
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-title text-ink">Payment history</h2>
        <p className="text-body-sm text-ink-muted">
          Basic stats; full metrics are post-MVP.
        </p>
      </div>
      {pulls.length === 0 ? (
        <div className="flex flex-col items-center px-5 py-8 text-center">
          <ReceiptText className="h-6 w-6 text-ink-subtle" />
          <p className="mt-2 text-body-sm text-ink-muted">
            No payments yet — the first pull appears here after the period
            boundary.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {pulls.map((pull) => (
            <li
              key={pull.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-body-sm"
            >
              <div className="min-w-0">
                <p className="text-ink">{pull.date}</p>
                <p className="truncate font-mono text-ink-subtle">{pull.txid}</p>
              </div>
              <div className="text-right">
                <Amount
                  minor={pull.amountMinor}
                  unit={pull.unit}
                  className="text-ink"
                />
                {pull.settleMinor && pull.settleUnit && (
                  <p className="text-body-sm text-ink-subtle">
                    paid as{" "}
                    <Amount minor={pull.settleMinor} unit={pull.settleUnit} />
                  </p>
                )}
              </div>
              <span
                className={cn(
                  "text-label uppercase",
                  statusStyle[pull.status ?? "paid"],
                )}
              >
                {pull.status ?? "paid"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}