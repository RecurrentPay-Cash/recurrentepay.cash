import { CheckCircle2, XCircle } from "lucide-react";
import Card from "./ui/card";

const rows = [
  {
    ok: true,
    label: "Funded — escrow ≥ payable",
    detail: "Access granted.",
  },
  {
    ok: true,
    label: "Late txserver — balance covers the elapsed periods",
    detail: "Access stays granted (it's funding, not the clock).",
  },
  {
    ok: false,
    label: "Lapsed — escrow < payable",
    detail: "Denied until the supporter reactivates.",
  },
  {
    ok: false,
    label: "Partial funding",
    detail: "Arrears are not forgiven by a partial payment.",
  },
  {
    ok: false,
    label: "Stray send",
    detail: "Only the co-created escrow counts; a stray send does not grant access.",
  },
];

export default function GatingExplainer() {
  return (
    <Card className="p-5">
      <h2 className="text-title text-ink">How gating works</h2>
      <p className="mt-1 text-body-sm text-ink-muted">
        Access ={" "}
        <code className="rounded bg-paper-muted px-1 py-0.5 font-mono text-ink">
          escrow ≥ payable
        </code>{" "}
        (<code className="font-mono">payable = amount · n</code>), resolved from
        the co-created escrow — never the clock, and never a receipt.
      </p>
      <ul className="mt-3 space-y-2 text-body-sm">
        {rows.map((row) => {
          const Icon = row.ok ? CheckCircle2 : XCircle;
          return (
            <li key={row.label} className="flex gap-2">
              <Icon
                className={
                  row.ok
                    ? "mt-0.5 h-4 w-4 shrink-0 text-green-600 dark:text-green-300"
                    : "mt-0.5 h-4 w-4 shrink-0 text-danger"
                }
              />
              <span>
                <strong className="text-ink">{row.label}</strong>
                <span className="text-ink-muted"> — {row.detail}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}