# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two-sided, plus a demo role:

- **Supporters** — fans/members who subscribe to a creator and fund a recurring payment. Their job:
  subscribe to a plan, keep it funded, see what they owe, top up, and cancel at a period boundary.
- **Supportees (creators)** — people with a channel and one or more plans who receive recurring
  payments directly to their own wallet. Their job: publish plans, set a payout address, watch
  incoming payments, and set an auto-cancel policy for lapsed subs.
- **Dual-role users (e.g. hackathon judges)** — act as both supporter and supportee. Every
  subscription must be clearly labeled by the viewer's role, and the UI must let them switch roles
  without losing context.

## Product Purpose

RecurrentPay.Cash makes **recurring payments on Bitcoin Cash** work without a custodian. A
subscription is a **stateful covenant UTXO**: the contract enforces the amount, period, and payment
destinations on-chain; a transaction server triggers the pulls; both parties keep self-custody the
whole way, and payments land in the supportee's wallet automatically with no claim step. Success is a
subscriber who forgets about the plumbing because the money just moves, and a creator who never has
to trust a platform to hold their funds.

## Positioning

The subscription **state machine is enforced by a CashScript covenant**, not by a platform database.
Arrears are real and are never silently forgiven; active/paused is derived from the balance, not
stored; and authorization is **presence-always** (no signatures sit in the covenant unlocks). A
neighboring "recurring payments" product that runs on a custodian or an off-chain scheduler could not
truthfully copy that claim.

## Operating Context

- **Wallets:** BCH wallets via **WizardConnect** (Pattern A — the dapp builds, the wallet signs). This
  is the only wallet connection method in the MVP.
- **Networks:** development on **chipnet** (faucet `https://chipnet.cash/`); the demo and the shipped
  product run on **mainnet**. See the no-network-indicator constraint below.
- **Assets:** BCH (via the oracle contract) or a BCH CashToken (PUSD/MUSD), one asset per
  subscription. There is **no native BCH-denominated sub** — every BCH sub is an oracle sub.
- **Denominations:** token subs are shown in the token unit (PUSD/MUSD); oracle subs in the oracle's
  underlying unit — **USD** for a fiat sub, **XAU** for a gold sub — and settle in BCH.
- **Model:** a creator has **one channel** (MVP); a channel offers **plans** (off-chain templates);
  a subscription is one instance of a plan's terms on-chain. Channels, plans, levels, benefits, and
  content metadata are **off-chain platform data** with no on-chain representation.
- **Built for** BCH BLAZE 2026 (Nov 14–22, Mainnet Track).

## Capabilities and Constraints

**On-chain (covenant) — eight functions:** `pull`, `cancel`, `withdraw`, `reactivate`, `modify`,
`setPkh`, `migrate`, `fund`. The contract owns amount, period, mode, asset, and the three pkhs.

**The Three-Layer Rule.** Responsibility is split across three layers, and the app must respect the
boundary: it never assumes an on-chain guarantee the contract does not provide, and never asks the
contract to enforce off-chain metadata.

| Layer | Enforced by | Owns |
|---|---|---|
| On-chain | Covenant | amount, period, mode, asset, the three pkhs, the eight functions |
| Off-chain platform | txserver + Postgres | channels, plans, benefits, content metadata, messages, stats, mutual-consent relay, notifications |
| Client | Next.js app | validation, discovery, UX, wrong-asset prevention, consent-signing UI |

**Product constraints that the UI must honor:**
- **No network indicator.** Both the demo and the product run on mainnet; no chipnet/mainnet toggle
  or badge is shown anywhere.
- **No manual "recover" button.** Recovery from wrong-asset funding and similar is automatic; the app
  only explains what happened — it never asks the user to run a recovery tool.
- **0-conf is final.** The txserver operates on mempool state. The app updates displayed balance,
  config, status, and next payment as soon as the txserver reports a change, and shows **no**
  "pending confirmation" or "0-conf" state.
- **Content gating is balance-based** (`balance ≥ payable`), never clock-based.
- **Terms changes require mutual consent.** Editing a plan's amount or period never silently changes a
  live subscription; it goes through the `modify` mutual-consent flow (both parties sign).
- **Scheduled cancel is a request.** The app requests the cancel from the txserver (which rebuilds and
  broadcasts at the boundary) and shows a revocable pending state; the app does not build or hold the
  cancel transaction.
- **Service-key disclosure.** The platform holds the service key and can unilaterally cancel (the
  design's kill switch). This must be disclosed on the cancel card / terms, not buried.

**Undecided / open:** mutual-consent expiry window (value TBD; the requirement is only that it
expires and is revocable before signing).

## Brand Commitments

- **Name:** RecurrentPay.Cash (displayed with the green `.Cash`).
- **Tagline:** "Recurring stable-value payments, settled in BCH or stablecoins." ("Stable-value"
  covers USD/XAU oracle-denominated BCH subs and stablecoin token subs; one asset per subscription —
  the contract does **not** mix BCH and stablecoins, so the old "…or both" wording must not be used.)
  A longer positioning line for the repo/README: "Fiat-denominated, permissionless recurring payments
  for Bitcoin Cash."
- **Logo (isotype):** a circular coin/loop ring enclosing a tilted Bitcoin-style **B**, a **calendar
  chip** at lower-right, and a bold **up-right arrow** exiting the open top-right of the ring —
  coin + cycle + period + forward payment in one mark.
- **Wordmark:** "RecurrentPay.Cash" in a bold geometric/rounded sans — "RecurrentPay" cyan,
  ".Cash" green.
- **Palette:** brand green `#0AC18E` → cyan `#00E5E6` gradient (with `#32FFFF` highlight), on white,
  black for text. See `DESIGN.md`.
- **Asset paths:** SVG/PNG lockups live one level up in `~/Documentos/programacion/BCH/` (see
  `DESIGN.md` for the inventory).

## Evidence on Hand

- CashScript contracts and a passing test suite: `packages/contracts/` (token contract; oracle
  contract still unstarted).
- The authoritative requirements: `openspec/changes/recurrent-pay-mvp/` — `proposal.md`,
  `design.md`, `specs/` (web-app, txserver, platform, off-chain-data, subscription-contract).
- Brand logo files (SVG + PNG) in `~/Documentos/programacion/BCH/`.
- **Absences future work must not fabricate:** no real users, testimonials, customers, metrics,
  pricing, or traffic exist yet. Contracts are unfinished and must not be demoed on mainnet until the
  escrow-identity and reactivate changes land.

## Product Principles

1. **The contract is the authority for on-chain terms; the platform is the authority for metadata.**
   Never blur the layer boundary in copy or UI.
2. **Self-custody, always.** Neither party entrusts funds to the platform; payments land directly.
3. **Hide the machinery, not the truth.** The UX hides complexity (no recover button, no 0-conf
   state) but never hides obligations — arrears, paused state, and the service-key kill switch are
   stated plainly.
4. **Arrears are real.** A funded subscription pays every elapsed period; funding only some arrears
   leaves it paused. Only `reactivate` forgives arrears, and the UI must make that distinction clear.
5. **Changing terms is consent.** Anything that changes a live subscription's terms is a two-party
   flow, presented as a diff, never a one-sided save.

## Accessibility & Inclusion

No product-specific accessibility requirement was established. Default to WCAG AA contrast and
keyboard-operable flows; confirm with the user if a standard is required.