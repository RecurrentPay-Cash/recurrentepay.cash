import type { Metadata } from "next";
import Link from "next/link";
import Card from "@/components/ui/card";

export default function DocsPage() {
  return (
    <div>
      <p className="text-label uppercase text-ink-subtle">Docs</p>
      <h1 className="mt-1 text-display text-ink">Everything in one place</h1>
      <p className="mt-2 text-body text-ink-muted">
        How to use RecurrentPay.Cash — and how it works under the hood.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-title text-ink">User manual</h2>
          <p className="mt-1 text-body-sm text-ink-muted">
            Create a channel, offer plans, subscribe, fund, cancel, reactivate,
            and understand the paused state.
          </p>
          <Link
            href="/docs/manual"
            className="mt-3 inline-block text-link hover:underline"
          >
            Read the user manual →
          </Link>
        </Card>

        <Card className="p-5">
          <h2 className="text-title text-ink">Technical overview</h2>
          <p className="mt-1 text-body-sm text-ink-muted">
            The three-layer model, the covenant state machine, the txserver, and
            the mutual-consent flow.
          </p>
          <Link
            href="/docs/technical"
            className="mt-3 inline-block text-link hover:underline"
          >
            Read the technical overview →
          </Link>
        </Card>
      </div>

      <p className="mt-6 text-body-sm text-ink-subtle">
        Both documents are also available from the repository (README and the
        OpenSpec change) for the submission.
      </p>
    </div>
  );
}

export const metadata: Metadata = { title: "Docs" };
