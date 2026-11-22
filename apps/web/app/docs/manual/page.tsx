import type { Metadata } from "next";
import DocsHeading from "@/components/docs-heading";

export default function ManualPage() {
  return (
    <article className="docs-prose">
      <p className="text-label uppercase text-ink-subtle">User manual</p>
      <h1 className="mt-1 font-display text-[2.25rem] font-bold leading-tight text-ink">
        Using RecurrentPay.Cash
      </h1>
      <p>
        RecurrentPay.Cash lets a creator (<strong>supportee</strong>) accept
        recurring payments from supporters. Each subscription is enforced
        on-chain, a transaction server triggers the periodic pulls, and payments
        land in the creator&apos;s wallet — the platform never holds the funds.
      </p>

      <DocsHeading id="roles">Roles</DocsHeading>
      <ul>
        <li>
          <strong>Supportee</strong> — owns a channel, offers plans, and receives
          payments.
        </li>
        <li>
          <strong>Supporter</strong> — subscribes to a plan and funds the
          subscription.
        </li>
        <li>You can act as both.</li>
      </ul>

      <DocsHeading id="create-a-channel">Create a channel</DocsHeading>
      <ol>
        <li>
          Sign in or create an account. The account manages off-chain data
          (channel, plans, links); your wallet remains the on-chain authority.
        </li>
        <li>Open <em>Manage channel</em> and set the title, description, and cover URL.</li>
        <li>
          Optionally configure <a href="/docs/manual#auto-cancel">auto-cancel</a>,
          a channel-level policy.
        </li>
      </ol>

      <DocsHeading id="offer-plans">Offer plans</DocsHeading>
      <ul>
        <li>
          A <strong>plan is an off-chain template</strong>: name,
          description/benefits, amount, period, and asset/denomination. Creating
          it needs <strong>no wallet and no signature</strong>.
        </li>
        <li>
          Use <em>Add plan</em> to create one, and <em>Hide</em> / <em>Restore</em>{" "}
          to soft-delete. Hiding a plan removes it from discovery, but existing
          subscriptions stay valid.
        </li>
        <li>
          Mode (A/B) is a <strong>channel-level default</strong>, not a per-plan
          field.
        </li>
        <li>
          Each plan can have <strong>members-only messages</strong> (a title and
          plain text with links). Add, edit, or remove each message; supporters
          see the messages for their active plan while the subscription is
          funded.
        </li>
      </ul>

      <DocsHeading id="subscribe">Subscribe</DocsHeading>
      <ol>
        <li>Open a channel, or a shared plan link (terms are pre-filled).</li>
        <li>
          Select <em>Subscribe</em>. Connect a WizardConnect wallet if you are not
          connected yet.
        </li>
        <li>
          Preview the terms — denomination, amount and period, the settlement
          amount, and the first payment.
        </li>
        <li>
          Sign. Two transactions are signed by your wallet: create the
          subscription (mint the state NFT, co-create the escrow) and fund the
          first period.
        </li>
      </ol>

      <DocsHeading id="fund-top-up">Fund / top up</DocsHeading>
      <ul>
        <li>
          Top-up is offered only on <strong>active</strong> subscriptions. Add
          whole periods; the preview shows the amount, what you pay in the
          settlement asset, coverage before → after, and the resulting balance.
        </li>
        <li>
          An external send to the subscription can be absorbed by a top-up; tokens
          of another category are returned to you.
        </li>
        <li>
          Wrong-asset funding is blocked before signing. Wrong-asset sends are
          recovered automatically — there is no manual recover action.
        </li>
      </ul>

      <DocsHeading id="paused-state">Paused state</DocsHeading>
      <p>
        Active/paused is <strong>derived</strong>, not stored: a subscription is
        active when the escrow covers the elapsed periods
        (<code>escrow ≥ payable</code>). Arrears are real — a funded subscription
        pays every elapsed period, and funding only some arrears leaves it{" "}
        <strong>paused</strong>.
      </p>
      <p>
        Top-up is hidden on a paused subscription; use{" "}
        <strong>Reactivate</strong> instead.
      </p>

      <DocsHeading id="reactivate">Reactivate</DocsHeading>
      <ul>
        <li>Supporter-only, and only on paused subscriptions.</li>
        <li>
          Reactivating <strong>waives the arrears</strong>, pays the supportee the
          remaining balance, and starts fresh periods at the current terms. Fund
          one or more fresh periods.
        </li>
        <li>
          Reactivate is the <strong>only</strong> path that forgives arrears.
        </li>
      </ul>

      <DocsHeading id="cancel">Cancel</DocsHeading>
      <ul>
        <li>The cancel takes effect at the end of the current period — not immediately.</li>
        <li>
          The app requests the cancel from the transaction server, which builds
          and broadcasts it at the boundary. You can revoke before then.
        </li>
        <li>
          The supporter receives the remaining balance; the supportee is paid what
          was owed up to the boundary.
        </li>
        <li>
          The platform holds the <strong>service key</strong> and can cancel a
          subscription on the parties&apos; behalf.
        </li>
      </ul>

      <DocsHeading id="transfer">Transfer (change your pkh)</DocsHeading>
      <ul>
        <li>
          Supporter-only and unilateral — no supportee consent is needed. The
          supportee is unaffected; payments continue to them.
        </li>
        <li>
          You can change the refund/payout pkh to a new BCH address.
        </li>
        <li>
          <strong>Irreversible:</strong> the new address immediately controls
          refunds, cancel, and future payments. You lose those rights.
        </li>
      </ul>

      <DocsHeading id="auto-cancel">Auto-cancel (supportee)</DocsHeading>
      <p>
        A <strong>channel-level</strong> opt-in setting (default off). After N
        inactive periods, paused subscriptions are cancelled automatically. Both
        parties are notified before it fires, the supporter has a grace window to
        reactivate, and reactivating cancels the policy. It is never a
        per-subscription action.
      </p>

      <DocsHeading id="content-gating">Content gating</DocsHeading>
      <p>
        Members-only content is gated on <strong>funding</strong>
        (<code>escrow ≥ payable</code>), not on the clock. Receipt ownership alone
        grants nothing. Plans can hold <strong>multiple messages</strong>; a supporter
        sees the messages for the plan they are subscribed to.
      </p>

      <DocsHeading id="share-links">Share links</DocsHeading>
      <ul>
        <li>Share your channel, or a specific plan.</li>
        <li>
          Opening a plan link starts the subscribe flow with that plan&apos;s terms
          pre-filled. Hidden plans are never shared.
        </li>
      </ul>

      <DocsHeading id="notifications">Notifications</DocsHeading>
      <ul>
        <li>
          In-app notifications for pulls (success/failure), config changes,
          auto-cancel warnings, and proposals.
        </li>
        <li>
          Open the bell in the navbar to review them; mark each read/unread or
          mark all as read.
        </li>
        <li>
          Email/chat notifications are post-MVP; webhooks are available for
          integrations.
        </li>
      </ul>

      <DocsHeading id="settings">Settings and appearance</DocsHeading>
      <ul>
        <li>
          Open <strong>Settings</strong> to manage your connected wallet
          (reconnect / disconnect), notification alerts, and the theme
          (Light / Dark / System).
        </li>
        <li>
          The wallet is the on-chain authority; account details only manage
          off-chain channel data. Signing out never affects a live
          subscription.
        </li>
        <li>
          Preferences are local-only in the demo — email, webhooks, and account
          deletion are post-MVP.
        </li>
      </ul>

      <DocsHeading id="networks-and-the-demo">Networks and the demo</DocsHeading>
      <ul>
        <li>The production app runs on <strong>mainnet</strong> only (no network indicator).</li>
        <li>
          The demo adds a network selector (mainnet / chipnet / testnet) and
          minutes/hours period units (minimum 10 minutes) for quick tests. Use
          faucet funds on test networks.
        </li>
      </ul>

      <DocsHeading id="troubleshooting">Troubleshooting</DocsHeading>
      <ul>
        <li>
          <strong>Why is my subscription paused?</strong> The escrow is below what
          the elapsed periods require. Top up on an active sub; reactivate on a
          paused one.
        </li>
        <li>
          <strong>Why can&apos;t I top up?</strong> It is paused — use reactivate.
        </li>
        <li>
          <strong>Why didn&apos;t my cancel take effect?</strong> It is scheduled to
          the period boundary.
        </li>
        <li>
          <strong>Can&apos;t reach the txserver?</strong> Some state may be stale;
          the app retries automatically. Use <em>Retry now</em> to try
          immediately.
        </li>
        <li>
          <strong>Where are the funds?</strong> In the subscription&apos;s escrow;
          payments go directly to the supportee. The platform never holds them.
        </li>
      </ul>
    </article>
  );
}

export const metadata: Metadata = { title: "User manual" };
