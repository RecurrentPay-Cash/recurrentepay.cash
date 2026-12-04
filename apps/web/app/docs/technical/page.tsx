import type { Metadata } from "next";
import DocsHeading from "@/components/docs-heading";

export default function TechnicalPage() {
  return (
    <article className="docs-prose">
      <p className="text-label uppercase text-ink-subtle">Technical overview</p>
      <h1 className="mt-1 font-display text-[2.25rem] font-bold leading-tight text-ink">
        How RecurrentPay.Cash works
      </h1>
      <p>
        Recurring payments do not exist as a native BCH primitive. RecurrentPay
        puts the subscription state machine on-chain: a covenant UTXO enforces the
        amount, period, and payment destinations; a transaction server triggers
        the pulls; both parties keep self-custody throughout.
      </p>

      <DocsHeading id="three-layer-model">Three-layer model</DocsHeading>
      <table>
        <thead>
          <tr>
            <th>Layer</th>
            <th>Enforced by</th>
            <th>Owns</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>On-chain</td>
            <td>Covenant</td>
            <td>
              amount, period, mode, asset, the three pkhs, and the eight functions
            </td>
          </tr>
          <tr>
            <td>Off-chain platform</td>
            <td>txserver + Postgres</td>
            <td>
              channels, plans, benefits, content metadata, mutual-consent relay,
              notifications, scheduled cancels
            </td>
          </tr>
          <tr>
            <td>Client</td>
            <td>Next.js app</td>
            <td>
              validation, discovery, UX, wrong-asset prevention, consent signing
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        The contract has <strong>no concept</strong> of channel, plan, or benefit —
        those are off-chain metadata. Plans are off-chain templates; the contract
        stays one-subscription-one-terms.
      </p>

      <DocsHeading id="subscription-asset-model">Subscription asset model</DocsHeading>
      <ul>
        <li>
          <strong>Two contracts:</strong> an <strong>oracle</strong> subscription
          (paid in BCH, denominated in USD or XAU via oracles.cash) and a{" "}
          <strong>token</strong> subscription (CashToken stablecoins such as
          PUSD/MUSD, 2 decimals).
        </li>
        <li>
          <strong>One asset per subscription</strong> — no mixed BCH + token
          subscriptions. Moving between assets is a <code>migrate</code>.
        </li>
        <li>
          <strong>Denomination vs settlement:</strong> oracle terms are shown in
          USD/XAU and settle in BCH; token terms and settlement are the token.
        </li>
        <li>
          <strong>One mutable state NFT</strong> carries the ~121/122-byte
          commitment. A <strong>1-unit seed</strong> is held for the sub&apos;s life
          so the escrow UTXO always exists; it is refunded on cancel.
        </li>
        <li>
          <strong>Modes A/B</strong> differ only in the initial{" "}
          <code>lastPeriodTime</code>: A is pay-then-use (first pull immediately
          available); B is lock-then-use.
        </li>
        <li>
          <strong>Service fee</strong> is per period: <code>max(amount · 1%, 1 unit)</code>
          (oracle floor: fixed 1000 sats), split out of the payout.
        </li>
      </ul>

      <DocsHeading id="covenant-state-machine">Covenant state machine</DocsHeading>
      <p>Eight functions: <code>pull</code>, <code>cancel</code>, <code>withdraw</code>,
        <code>reactivate</code>, <code>modify</code>, <code>setPkh</code>,
        <code>migrate</code>, <code>fund</code>.
      </p>
      <DocsHeading id="settlement-arithmetic" level={3}>Settlement arithmetic</DocsHeading>
      <ul>
        <li><code>n = truncate((tx.time − lastPeriodTime) / period)</code> — elapsed periods.</li>
        <li><code>m = min(n, floor(spendable / amount))</code> — periods the escrow covers.</li>
        <li>Pay <code>m · amount</code> (split: supportee + service fee).</li>
        <li>
          <code>lastPeriodTime += m · period</code> — advance by periods{" "}
          <strong>actually paid</strong>, never by <code>n</code>, so arrears stay
          visible and a zero-balance subscription cannot advance its clock.
        </li>
        <li>Arrears: <code>n&apos; = n − m</code>.</li>
      </ul>
      <DocsHeading id="rules" level={3}>Rules</DocsHeading>
      <ul>
        <li><strong>Active/paused is derived</strong>: active ⇔ <code>escrow ≥ payable</code> (<code>payable = amount · n</code>); no status byte.</li>
        <li><strong>Cancel is boundary-gated</strong> — a mid-period cancel is scheduled and executes at the boundary.</li>
        <li><strong>Reactivate is the only path that forgives arrears</strong>: it pays the supportee the remaining balance and realigns the grid.</li>
        <li><strong>Withdraw</strong> lets the supporter reclaim everything above what is still owed, minus the seed.</li>
        <li><strong>Authorisation is presence-always</strong> — an action is authorized by an input spending the actor&apos;s address; no signatures sit in the covenant unlocks.</li>
      </ul>

      <DocsHeading id="transaction-server">Transaction server</DocsHeading>
      <ul>
        <li>Watches active covenants via Electrum/Fulcrum.</li>
        <li>
          Executes pulls with m-period catch-up — including the oracle fetch for
          BCH subscriptions — and tracks derived state in Postgres.
        </li>
        <li>
          Operates on 0-conf (mempool) state; the app treats it as final and shows
          no pending/0-conf indicator.
        </li>
        <li>
          Holds scheduled cancels and rebuilds them at the boundary; runs the
          channel auto-cancel policy; relays mutual-consent proposals; emits
          notifications (pre-due, success/failure, config change).
        </li>
      </ul>

      <DocsHeading id="mutual-consent-flow">Mutual-consent flow</DocsHeading>
      <ul>
        <li>
          <strong>Only the supportee initiates</strong> <code>modify</code> (terms)
          or <code>migrate</code> (asset); the <strong>supporter accepts or
          rejects</strong>. A supporter-initiated change would spam supportees.
        </li>
        <li>
          The proposal is stored off-chain and <strong>rebuilt at signing time</strong>
          — a pre-signed transaction is invalidated by any intervening covenant
          spend. It expires (default 24h) and is revocable by the supportee; it is
          void if the subscription is spent first.
        </li>
        <li>
          <code>setPkh</code> (changing the refund/payout pkh) is a separate{" "}
          <strong>supporter-only, unilateral</strong> action — the new address
          immediately controls refunds, cancel, and future payments.
        </li>
      </ul>

      <DocsHeading id="security-and-limitations">Security and limitations</DocsHeading>
      <ul>
        <li>
          <strong>Service key / kill switch:</strong> the platform can cancel on the
          parties&apos; behalf; the cancel card discloses this prominently.
        </li>
        <li>
          <strong>Arrears are never silently forgiven</strong> — only reactivate
          waives them.
        </li>
        <li>
          <strong>Migrate fairness</strong> is consent-based; the token contract
          has no oracle and cannot verify an exchange rate.
        </li>
        <li>
          <strong>Wrong-asset sends are recovered automatically</strong>; there is
          no manual recover button.
        </li>
        <li>
          <strong>Contracts are unfinished:</strong> the escrow-identity and
          reactivate-redesign changes are not yet implemented, and the oracle
          contract is not started. Do not hold real value until those land.
        </li>
      </ul>

      <DocsHeading id="pre-work-disclosure">Pre-work disclosure</DocsHeading>
      <p>
        Per the BCH BLAZE 2026 rules, the CashScript contracts and their test suite
        were built before the event in a separate repository and forked into this
        monorepo at kickoff. Everything else — monorepo foundation, txserver, web
        app, end-to-end runs, and deployment — is built during the event. The test
        suite is the evidence of the pre-work.
      </p>

      <DocsHeading id="references">References</DocsHeading>
      <ul>
        <li>
          OpenSpec change: <code>openspec/changes/recurrent-pay-mvp/</code>{" "}
          (proposal, design, specs, tasks)
        </li>
        <li>Contracts and tests: <code>packages/contracts/</code></li>
        <li>Status and disclosure: <code>README.md</code> in the repository root.</li>
      </ul>
    </article>
  );
}

export const metadata: Metadata = { title: "Technical overview" };
