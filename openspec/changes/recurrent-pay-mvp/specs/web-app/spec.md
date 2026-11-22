# Web App — Requirements

Next.js + Tailwind. WizardConnect (Pattern A: dapp builds, wallet signs). The app is the front
door for creating, monitoring, and managing subscriptions, and for the off-chain channel/plan
experience that wraps them.

## Three-Layer Rule

RecurrentPay splits responsibility across three layers. The app SHALL respect the boundary: it
never assumes an on-chain guarantee the contract does not provide, and it never asks the contract
to enforce off-chain metadata.

| Layer | Enforced by | Owns |
|---|---|---|
| On-chain (contract) | Covenant | amount, period, mode, asset, the three pkhs, and the eight functions: `pull`, `cancel`, `withdraw`, `reactivate`, `modify`, `setPkh`, `migrate`, `fund` |
| Off-chain platform (txserver + Postgres) | txserver | channels, plans, benefits, content metadata, messages, stats, mutual-consent relay, notifications |
| Client (web app) | Next.js | validation, discovery, UX, wrong-asset prevention, consent-signing UI |

The contract has **no concept** of channel, plan, level, or benefit — those are off-chain
metadata. A plan is an **off-chain template**; the contract stays one-subscription-one-terms. The
off-chain data model (channels, plans, benefits, subscription links, accounts) is specified in
`openspec/changes/recurrent-pay-mvp/specs/off-chain-data/spec.md`; the txserver side of it is
owned by the txserver spec.

## Scope

**MVP:** marketing site + dapp home; off-chain account register/login; WizardConnect wallet;
channel + plan management (soft-delete/hide only); create-from-plan; wrong-asset prevention +
automatic recovery; live status + future-period coverage; fund/withdraw/cancel/reactivate/modify/
migrate; mutual-consent flow; retry/dunning UX; shareable links; auto-cancel policy UI; docs.

**Post-MVP:** see § Out of MVP Scope.

## ADDED Requirements

### Requirement: Layer separation (on-chain / platform / client)
The app SHALL treat the subscription contract as the sole authority for on-chain terms (amount,
period, mode, asset, the three pkhs, and the eight covenant functions) and SHALL treat channels,
plans, levels, and benefits as **off-chain platform metadata** with no on-chain representation.
Client-side validation, discovery, and UX SHALL live in the app. The app SHALL NOT imply that an
off-chain policy (benefits, plan visibility, content) is enforced by the covenant.

#### Scenario: Plan metadata is off-chain
- **GIVEN** a supportee who edits a plan's title, description, or benefits
- **WHEN** the change is saved
- **THEN** no covenant transaction is built (the contract has no plan concept), and only live
  subscriptions' platform records are affected

#### Scenario: On-chain terms are not editable off-chain
- **GIVEN** a live subscription
- **WHEN** the supportee changes a plan's amount or period
- **THEN** the app does not present this as changing the live subscription; a terms change requires
  the **mutual-consent** `modify` flow (both parties sign), and the contract remains the authority

#### Scenario: Benefits policy is a platform policy, not a guarantee
- **GIVEN** a supportee who changes a plan's benefits
- **WHEN** the change is saved
- **THEN** the app applies it only to periods not yet paid or escrowed (a **platform policy**, not
  a contract guarantee) and notifies affected supporters, who may keep or cancel their sub

### Requirement: Marketing site and dapp shell
The app SHALL provide a marketing site (idea overview, main features, a **Launch Dapp** button in
the navbar, and a **Learn More** link to the site from inside the dapp) and a dapp home page with
the channel cover, title, and a short caching description, plus register/login controls. The
**production** app (`recurrentpay.cash`) SHALL NOT show a network indicator: it runs on **mainnet**
only. The **demo** subdomain (`demo.recurrentpay.cash`) MAY show a demo badge and a network selector
(mainnet / chipnet / testnet) and MAY offer minutes/hours period units (minimum 10 minutes); the
production app SHALL offer **days only** and no network switch.

#### Scenario: Launch the dapp
- **GIVEN** a visitor on the marketing site
- **WHEN** they click **Launch Dapp**
- **THEN** the dapp home loads with the channel cover, title, and description, and register/login
  controls in the navbar

#### Scenario: No network indicator (production)
- **GIVEN** any page in the production app
- **WHEN** it renders
- **THEN** no network toggle or badge is shown (production is mainnet only)

#### Scenario: Demo network switch
- **GIVEN** a user on the demo subdomain
- **WHEN** they pick chipnet or testnet
- **THEN** the demo shell shows the selected network and the demo wizard offers minutes/hours periods

#### Scenario: Learn more returns to the site
- **GIVEN** a user inside the dapp
- **WHEN** they click **Learn More**
- **THEN** the marketing site opens

### Requirement: Off-chain account (register / login)
For the MVP the app SHALL provide an **off-chain account** (register/login) that ties a user to
their channel, plans, and subscription links. The MVP account SHALL NOT be an NFT/username
account (that is post-MVP); wallet identity remains the on-chain authority.

#### Scenario: Register and log in
- **GIVEN** a new user
- **WHEN** they register and later log in
- **THEN** they can manage their channel and plans, and see their subscriptions, without a
  wallet-based NFT account

#### Scenario: Wallet is still the authority
- **GIVEN** a logged-in user
- **WHEN** any on-chain action is taken (create, fund, cancel, …)
- **THEN** it is authorized by the connected wallet's presence, not by the off-chain account

### Requirement: Wallet connection (WizardConnect)
The app SHALL connect to BCH wallets via WizardConnect, displaying a QR code for the wallet to
scan, deriving addresses locally from shared xpubs, and requesting signatures over the encrypted
relay. WizardConnect SHALL be the **only** wallet connection method in the MVP.

#### Scenario: Connect via QR
- **GIVEN** a user with a WizardConnect-compatible wallet
- **WHEN** the user scans the app's QR code
- **THEN** the app derives the user's addresses, shows the connected address, and persists the
  session across refreshes

#### Scenario: Role switching for judges and dual-role users
- **GIVEN** a user acting as both supporter and supportee (e.g. a judge)
- **WHEN** they open the app
- **THEN** they can view and act in both roles, with each subscription clearly labeled by the
  viewer's role

### Requirement: API authentication proof
The app SHALL prove control of a party's pkh for every state-mutating or subscription-listing call
(schedule/revoke a cancel, set the auto-cancel policy, read notifications, list subscriptions) —
either by a wallet signature over a server-issued challenge, or by a session established at
WizardConnect connection. Reads SHALL be scoped to the authenticated pkh.

#### Scenario: Unauthenticated action blocked in the UI
- **GIVEN** a user with no connected/verified wallet
- **WHEN** they attempt a state-mutating action
- **THEN** the app prompts them to connect and prove ownership before sending the request

#### Scenario: Reads are scoped
- **GIVEN** an authenticated wallet (pkh)
- **WHEN** the app lists subscriptions or reads notifications
- **THEN** the txserver returns only data scoped to that authenticated pkh

### Requirement: Channel management
The app SHALL let a supportee create and edit a channel with a **title, cover, and description**,
and set the channel's **payout address** (the supportee pkh). For the MVP a creator has **one
channel** (multi-channel is post-MVP).

#### Scenario: Create a channel
- **GIVEN** a logged-in supportee
- **WHEN** they set a title, cover, and description
- **THEN** the channel is saved off-chain and its public page renders those fields

#### Scenario: Set where to get paid
- **GIVEN** a supportee with a channel
- **WHEN** they set the payout address
- **THEN** new subscriptions created from the channel's plans route payments to that address

#### Scenario: One channel per creator (MVP)
- **GIVEN** a creator who already owns a channel
- **WHEN** they attempt to create another
- **THEN** the app prevents it (multi-channel is post-MVP)

### Requirement: Plan management
The app SHALL let a supportee create and edit **off-chain plan templates** per channel, each with
title, description, amount, period, benefits (a text list), the asset (BCH/token), and a default
mode. Plans SHALL be **soft-deleted / hidden**, never hard-deleted — a hard delete would orphan
live subscriptions created from the plan. The supportee SHALL offer one or both payment options
(BCH subs, token subs) as channel payment options.

#### Scenario: Create and edit a plan
- **GIVEN** a supportee with a channel
- **WHEN** they create a plan (title, description, amount, period, benefits, asset)
- **THEN** the plan is saved off-chain and offered to supporters as a one-click option

#### Scenario: Delete hides, never removes
- **GIVEN** a plan with live subscriptions
- **WHEN** the supportee deletes it
- **THEN** the plan is hidden from discovery but the live subscriptions remain valid and visible
  (no hard delete, no orphaning)

#### Scenario: Offer BCH, token, or both
- **GIVEN** a supportee configuring a channel
- **WHEN** they choose payment options
- **THEN** they may offer BCH subs, token subs, or both, and supporters may only choose among the
  offered options

#### Scenario: Plan is a template, not a contract
- **GIVEN** a plan
- **WHEN** a supporter creates a subscription from it
- **THEN** the plan's fields seed the creation wizard, but the resulting covenant carries one
  subscription's terms only (the plan is not referenced on-chain)

### Requirement: Subscription creation
The app SHALL offer a creation wizard that can start from a **plan** (one-click) or from scratch:
pick the asset among the supportee's **offered** options (BCH via oracle / token), enter amount,
period, supportee and service addresses, preview the resulting contract parameters, the **service
fee** (percentage with the per-period minimum, so micro-subs show their true cost) and total
funding — **one period (`amount`) plus the 1-unit seed** — then build the funding transaction for
wallet signing. Because the state NFT and the escrow must be **co-created**, the wizard SHALL
build them as outputs of a single transaction.

**Mode** SHALL be a **per-channel default**, resolved at creation. Once a subscription exists, its
mode is **immutable** and no mode change is ever retroactive. (A per-plan override is post-MVP.)

Creation SHALL be a **two-transaction flow**, in order:

1. **Carrier `P`** — a transaction whose **output 0** is the genesis carrier (a dust UTXO, or the
   payment-asset UTXO itself; it may be the same UTXO). `P.txid` becomes `stateCategory`.
2. **Creation `C`** — spends `(P, 0)`, mints the state NFT (category `P`, `mutable`, never
   `minting`) and the escrow (`≥ amount + seed`), both locked to the covenant address.

The wizard SHALL derive `stateCategory` from the **signed** carrier (sign `P` → hash → build `C`),
and SHALL NOT rebuild `P` once `C` is built — the category, and therefore the covenant address,
would change. It SHALL broadcast `P` before `C`.

#### Scenario: Create a token subscription
- **GIVEN** a connected wallet with PUSD
- **WHEN** the user completes the wizard (mode B, $10/month, supportee address)
- **THEN** the app builds a carrier `P`, derives `stateCategory = P.txid` from the signed bytes,
  builds the creation tx locking the initial period amount **plus the seed** and one `mutable` state
  NFT at the address derived from that category, the wallet signs both, and the subscription appears
  on the dashboard active

#### Scenario: Create from a plan
- **GIVEN** a published plan offering BCH and a token
- **WHEN** the supporter picks the plan and chooses one of the offered assets
- **THEN** the wizard pre-fills the plan's terms, records the plan→subscription link off-chain, and
  proceeds with the two-tx creation flow

#### Scenario: Mode is a channel default, applied at creation
- **GIVEN** a channel whose default mode is B
- **WHEN** a subscription is created
- **THEN** the sub is created in mode B; changing the channel default later does not affect it

#### Scenario: Mode is immutable per subscription
- **GIVEN** a live subscription
- **WHEN** the supportee changes the channel's default mode
- **THEN** the live subscription's mode is unchanged (mode is never retroactive)

#### Scenario: The category and address are known before broadcast
- **GIVEN** a signed carrier `P`
- **WHEN** the wizard builds the creation transaction
- **THEN** it shows the resulting covenant address before either transaction is broadcast

#### Scenario: Creation builder satisfies the genesis validator
- **GIVEN** any creation the wizard produces
- **WHEN** the txserver validates the genesis transaction on discovery
- **THEN** it passes: exactly one state NFT of the category with the **`mutable`** capability, **no
  `minting`** NFT of the category, and an escrow **co-created** with the state NFT (same
  transaction), locked to the covenant script, funded with at least `amount + seed`

#### Scenario: Address validation
- **GIVEN** the user enters a counterparty address
- **WHEN** the address is not a standard single-key address
- **THEN** the app warns (contract destinations are v2) and blocks submission

#### Scenario: Cost stability for both assets
- **GIVEN** a subscription with fixed terms
- **WHEN** the market price changes
- **THEN** the subscription's cost does not increase: BCH subs are USD-denominated via the oracle
  (the fiat cost is fixed; the sats per period vary with price), and token subs are fixed in token
  units — no caveat for either

### Requirement: Wrong-asset prevention and automatic recovery
The app SHALL prevent funding a subscription with the wrong asset: the funding path SHALL be
restricted to the subscription's asset (BCH for an oracle sub, the sub's token category for a
token sub), validated client-side before signing. If value is nonetheless sent directly to the
covenant address (a stray), recovery SHALL be **automatic** — the txserver consolidation sweep
folds stray funds into the escrow and clears foreign-category tokens to the supporter. The app
SHALL NOT expose a manual "recover" button; complexity is hidden.

#### Scenario: Wrong asset blocked before signing
- **GIVEN** a token subscription for PUSD and a wallet holding only BCH
- **WHEN** the supporter attempts to fund it
- **THEN** the app blocks the funding transaction and explains the required asset

#### Scenario: Mis-sent value is recovered automatically
- **GIVEN** a supporter who sent the wrong asset directly to the covenant address
- **WHEN** the txserver consolidation sweep runs
- **THEN** the value is folded into the escrow (stray funds) or returned to the supporter (foreign
  tokens) **without** the user taking any action, and the app notifies them after the fact

#### Scenario: No manual recover control
- **GIVEN** any subscription with recoverable stray value
- **WHEN** the user views the app
- **THEN** no "recover" button is offered (recovery is automatic; the app only explains what
  happened)

### Requirement: Dashboard
The app SHALL list the user's subscriptions (as supporter, supportee, or service) with derived
status: active, paused (underfunded), due, canceled. Each card SHALL show amount, period, next
payment estimate, escrow balance, and quick actions, and SHALL show **how many future periods the
balance can pay** (`floor(escrow / amount)`). The balance SHALL always be presented as the
**escrow** — strays are never shown as, or counted toward, the balance.

Stray funds-category UTXOs SHALL be **hidden as a concept**. The app SHALL NOT expose a direct-send
or consolidate action, and all app-built transactions SHALL use the subscription's **funds
category** (the app SHALL NOT let the user fund with a different token category). The txserver
sweeps strays automatically when it builds a transaction (see the txserver spec § Stray-value
sweep). External value is surfaced only through the notices below, never as a separate balance line.

> **The app never builds a direct send.** It exposes no raw "send to this address" action and never
> funds with a different token category, so any value that reaches the covenant address outside the
> app's accounting arrived from elsewhere (e.g. a manual transfer from a user's wallet). The
> txserver watches the address and handles such value regardless of source.

#### Scenario: Future-period coverage is shown
- **GIVEN** a supporter with an escrow of `3 · amount + seed`
- **WHEN** they view the sub
- **THEN** the app shows that the balance can pay **3 future periods** (`floor(escrow / amount)`)

#### Scenario: External value absorbed by a user transaction
- **GIVEN** a subscription with stray funds-category UTXOs and/or foreign-category tokens at the
  covenant address
- **WHEN** the user builds a `fund`/`withdraw`/`cancel` transaction that includes them
- **THEN** the pre-sign preview itemizes what the transaction does with that value (e.g. "you added
  X; an external send of Z was absorbed — the contract now covers Y periods" for `fund`; "you
  recovered X; N tokens were sent to your address" for `withdraw`/`cancel`)

#### Scenario: External value absorbed by the txserver
- **GIVEN** a subscription with strays the txserver sweeps when it builds a transaction (no user transaction)
- **WHEN** the transaction is broadcast and accepted (0conf — no block wait)
- **THEN** the app notifies the user **after** the fact (the balance changes with an explanation),
  since there was no transaction for the user to preview

> **Rule:** a **user** transaction that absorbs external value is explained **before signing** (the
> preview); an **automatic** txserver sweep is explained **after it is broadcast** (a notification,
> fired on 0conf acceptance — not on block confirmation, and not on tx build). The balance is always
> escrow; strays are never surfaced on their own, so the app never shows value that is not yet in
> the escrow.

#### Scenario: Paused subscription surfaced (supporter)
- **GIVEN** a subscription whose escrow (co-created funds UTXO, seed excluded) is below the next
  requirement, viewed by the supporter
- **WHEN** the supporter opens the dashboard
- **THEN** the sub shows "paused — reactivate to resume" with **reactivate as the only resume
  action**, plus a **cancel** action. No top-up action is offered: the supporter had no content
  access during the elapsed periods, so funding them from the web app is not exposed (it may be
  re-added later if users ask). The app SHALL NOT broadcast a fund that leaves the sub paused

#### Scenario: Paused subscription surfaced (supportee)
- **GIVEN** a paused subscription viewed by the supportee
- **WHEN** the supportee opens the dashboard
- **THEN** the sub shows "paused for X periods — awaiting supporter reactivation" with links to
  **configure auto-cancel** and **cancel paused subscription**

#### Scenario: Supportee sees the per-period total
- **GIVEN** a supportee with several active subs
- **WHEN** they view their dashboard
- **THEN** the app shows the total amount per period they receive across those subs

#### Scenario: Hide technical details
- **GIVEN** any dashboard card
- **WHEN** it renders
- **THEN** covenant internals (utxos, outpoints, commitment bytes, script) are hidden behind
  plain-language status and actions

### Requirement: Realtime state (0-conf treated as final)
The txserver operates on **0-conf (mempool)** state. The app SHALL **update the subscription state
it displays — balance, configuration, status, next payment — as soon as the txserver reports the
change**, and SHALL **treat 0-conf as final**. The app SHALL NOT show a distinct "0-conf" or
"pending confirmation" state, and SHALL NOT gate any displayed value or action on block
confirmation.

#### Scenario: State updates on broadcast acceptance
- **GIVEN** a transaction (pull/fund/modify/cancel) broadcast and accepted into the mempool
- **WHEN** the app next polls the txserver
- **THEN** the displayed balance, config, and status reflect the new state — with no pending/0-conf
  indicator

#### Scenario: No confirmation gating
- **GIVEN** any subscription action the user takes
- **WHEN** the txserver reports it accepted
- **THEN** the app reflects it immediately (no "waiting for confirmation" UI)

### Requirement: Actions (top-up, cancel, modify, transfer, withdraw, reactivate, migrate)
The app SHALL support: top-up (fund tx, **active subs only**), cancel (boundary-gated — a cancel
initiated mid-period does **not** take effect immediately; it is scheduled and executes at the
period boundary), modify (amount/period terms; oracle-key change for BCH subs), migrate (asset
swap for token subs; oracle-key swap for BCH subs — mutual, or service-initiated for emergency
recovery), pkh transfer (self-service, with strong confirmation UX explaining what the new address
will control), withdraw, and reactivate.

Top-up SHALL be offered only on **active** subscriptions. On a paused sub the app SHALL hide the
top-up action and redirect the supporter to **reactivate** instead, and SHALL never build a fund
transaction that would leave the sub paused. The app SHALL build every transaction with the
subscription's **funds category** — it SHALL NOT offer a direct send to the covenant address, and
SHALL NOT let the user fund with a different token category.

Cancel SHALL be available to both roles. Selecting cancel opens a **cancel card** that explains the
function and lists, concisely, the consequences **for the viewer's role** (different for supporter
than for supportee).

When a `fund`/`withdraw`/`cancel` transaction includes external value (stray funds absorbed into the
escrow, or foreign-category tokens returned to the supporter), the pre-sign preview SHALL itemize
what the transaction does with it (see the Dashboard requirement).

#### Scenario: Early cancel is scheduled to the boundary
- **GIVEN** a subscription mid-period
- **WHEN** the user attempts to cancel
- **THEN** the app explains the cancel does not take effect until the current period's boundary,
  and offers to **schedule** it (the app submits a schedule request to the txserver, which rebuilds
  and broadcasts the cancel at the boundary — the app never builds or holds the cancel tx) or
  **remind later**

#### Scenario: No direct send and no wrong-category funding
- **GIVEN** a user on a subscription's page
- **WHEN** they look for a way to send funds to the covenant
- **THEN** the app offers only the `fund` action (built with the subscription's funds category) —
  it exposes no raw "send to this address" action and no way to fund with a different token category

#### Scenario: Cancel card consequences (supporter)
- **GIVEN** a supporter opening the cancel card
- **WHEN** the card is shown
- **THEN** it states that the refund of everything remaining (`totalIn − paid`: seed + strays) is
  returned to the supporter's address, the future funding obligation ends, and the supportee is
  paid what is already owed up to the cancel boundary

#### Scenario: Cancel card discloses the service kill switch
- **GIVEN** a user opening the cancel explanation
- **WHEN** the card is shown
- **THEN** it states — prominently, not in a footnote — that the platform holds the **service key**
  and **can unilaterally cancel a subscription** on the parties' behalf, in addition to the
  user-initiated paths

#### Scenario: Cancel card consequences (supportee)
- **GIVEN** a supportee opening the cancel card
- **WHEN** the card is shown
- **THEN** it states that the relationship terminates and no further periods accrue, and that the
  remaining balance is refunded to the **supporter** (the supportee recovers nothing directly)

#### Scenario: Transfer confirmation
- **GIVEN** a supporter transferring their sub to a new address
- **WHEN** the user reviews the tx
- **THEN** the app clearly states: "the new address will control refunds, cancel, and future
  payments; you lose these rights immediately"

#### Scenario: Modify and migrate require consent
- **GIVEN** a user choosing modify (terms) or migrate (asset)
- **WHEN** they open the action
- **THEN** the app routes them into the **mutual-consent flow** (below), not a unilateral tx

### Requirement: Mutual consent flow (modify / migrate)
`modify` and `migrate` require **both parties present in one transaction**. **Only the supportee
initiates** a `modify`/`migrate` proposal; the **supporter accepts or rejects** it. (A supporter-
initiated change would spam supportees with proposals. `setPkh` — changing the refund/payout pkh — is
a separate **supporter-only, unilateral** action, not mutual consent.) The app SHALL implement the
flow:

1. The supportee proposes new terms (amount/period for `modify`; asset/oracle for `migrate`).
2. The app builds the tx: the covenant input + the **supportee's own input** (presence) + the
   **supporter's input** (presence, added later).
3. The supportee signs their input → a **partially-signed tx**.
4. The txserver stores the proposal and notifies the supporter (in-app / webhook).
5. The supporter opens it, reviews the terms in a clear **diff UI**, and **accepts** (adds their
   input and signs) or **rejects**.
6. The txserver broadcasts; both parties are notified.

The counterparty action SHALL be labelled **Accept**; the decline action SHALL be labelled **Reject
changes**.

The tx SHALL be **rebuilt at signing time**, never held as raw bytes: a pre-signed transaction is
bound to specific outpoints and is invalidated by any intervening covenant spend. The supportee
SHALL pay the network fee. A proposal SHALL **expire** after **24 hours** (configurable) and SHALL
be **revocable** by the supportee before the supporter accepts; it SHALL be **void** if the
subscription is spent by anything else first.

#### Scenario: Supportee proposes a terms change
- **GIVEN** a supportee who wants to change the amount
- **WHEN** they submit the proposal
- **THEN** the app builds the tx with the covenant input and the supportee's input, the supportee
  signs, and the txserver stores the partially-signed proposal and notifies the supporter

#### Scenario: Supporter accepts or rejects a proposal
- **GIVEN** a supporter who received a modify/migrate proposal
- **WHEN** they open it
- **THEN** the app shows a side-by-side **diff** of old vs new terms (and, for migrate, the asset) and
  the per-party impact, with **Accept** and **Reject changes** actions

#### Scenario: Supportee cancels after a rejection
- **GIVEN** a supportee whose modify/migrate proposal the supporter rejected
- **WHEN** they open the rejected proposal
- **THEN** the app states the subscription keeps its current terms and offers to **cancel the
  subscription** (boundary-scheduled via the txserver)

#### Scenario: Supporter cannot initiate a terms change
- **GIVEN** a supporter wanting to change amount/period or migrate the asset
- **WHEN** they look for the action
- **THEN** no modify/migrate initiation is offered (only the supportee proposes); the supporter can
  change their own pkh via `setPkh` (unilateral)

#### Scenario: Proposal is rebuilt, not replayed
- **GIVEN** a stored proposal and an intervening covenant spend (e.g. a `pull`)
- **WHEN** the supporter accepts
- **THEN** the app rebuilds the tx against the current outpoints and commitment (the raw
  pre-signed bytes would be invalid), so any `setPkh` or term change in the meantime is picked up

#### Scenario: Expiry and revocation
- **GIVEN** a proposal the supporter has not accepted
- **WHEN** the expiry window passes or the supportee revokes it
- **THEN** the proposal is dropped and no transaction is broadcast

#### Scenario: Migrate diff shows the asset swap
- **GIVEN** a migrate proposal from PUSD to MUSD
- **WHEN** the counterparty reviews it
- **THEN** the diff shows the old and new asset, the re-denominated amount (if any), and that only
  the unearned remainder is migrated after the settle

### Requirement: Scheduled cancel (request and revoke)
A cancel initiated mid-period is **boundary-gated** and cannot confirm before the period ends. The
app SHALL **request** a scheduled cancel through the txserver API and SHALL NOT build or hold a
cancel transaction itself (the txserver holds the schedule and rebuilds the cancel fresh at the
boundary — a pre-signed tx is invalidated by any intervening spend). The app SHALL:

- send the schedule request authenticated as a party (see § API authentication proof);
- display the pending scheduled cancel on the sub, with the boundary time;
- offer **revoke** before the boundary;
- clear the pending state when the txserver reports it fired, was revoked, or became void.

#### Scenario: Schedule, then revoke
- **GIVEN** a subscription mid-period
- **WHEN** the user requests a cancel
- **THEN** the app explains the cancel takes effect at the period boundary, submits a schedule
  request to the txserver, and shows the pending state — it does not build the cancel tx

#### Scenario: The txserver fires the cancel
- **GIVEN** a pending scheduled cancel
- **WHEN** the boundary passes and the txserver broadcasts it
- **THEN** the app reflects the canceled state (via the txserver, 0-conf — see the realtime-state
  requirement)

#### Scenario: Revoke before the boundary
- **GIVEN** a pending scheduled cancel
- **WHEN** the user revokes it before the boundary
- **THEN** the app clears the pending state and normal pulls resume

### Requirement: Retry / dunning UX
The app SHALL surface a user-facing recovery flow for failed or paused pulls: when a pull fails
because the escrow is short, the supporter SHALL be notified with the shortfall and a one-tap path
to **reactivate** (the only resume action on a paused sub), and the supportee SHALL see the paused
state and their auto-cancel/cancel options. The txserver retries the pull each cycle while the sub
is funded; the app SHALL reflect retry/pending status.

#### Scenario: Failed pull guides recovery
- **GIVEN** a subscription whose pull failed because the escrow was below `payable`
- **WHEN** the supporter opens the app
- **THEN** the app shows the shortfall and a one-tap **reactivate** action (no top-up, per the
  paused-sub rule)

#### Scenario: Retry is automatic
- **GIVEN** a sub that was underfunded at one boundary and then funded
- **WHEN** the txserver's next cycle runs
- **THEN** the pull is retried automatically and the app shows the sub active again

### Requirement: Shareable channel and plan links
The app SHALL provide shareable links to a channel and to a plan so a supportee can offer
one-click plans to supporters. Opening a plan link SHALL start the creation wizard pre-filled with
that plan's terms.

#### Scenario: One-click plan link
- **GIVEN** a supportee sharing a plan link
- **WHEN** a supporter opens it
- **THEN** the creation wizard opens pre-filled with the plan's terms and offered assets

#### Scenario: Channel link
- **GIVEN** a supportee sharing a channel link
- **WHEN** a visitor opens it
- **THEN** the channel page renders with its title, cover, description, and visible plans

### Requirement: Subscription detail and receipts
The app SHALL show a subscription detail page (terms, history of pulls, notifications) and, if
receipts ship, a receipts view rendering the user's receipt NFTs with a link to live status.

#### Scenario: Live status over snapshot
- **GIVEN** a receipt NFT minted at creation (snapshot values)
- **WHEN** the user opens the receipt link
- **THEN** the app resolves the sub ID and shows live values (next payment, balance, status)

#### Scenario: Payment history
- **GIVEN** a subscription with several pulls
- **WHEN** the user opens the detail page
- **THEN** the app lists the pulls with amounts and dates (basic stats; full metrics are post-MVP)

### Requirement: Content gating (supportee-side, if demoed)
The app SHALL gate content on **funding**, not on the clock: access is granted when
`escrow ≥ payable` (`payable = amount · n`), where `escrow` is the co-created funds UTXO
(seed excluded), resolved via the txserver API. Receipt ownership alone SHALL NOT grant access.

#### Scenario: Lapsed subscription
- **GIVEN** a subscriber whose escrow no longer covers the elapsed periods
- **WHEN** they access gated content
- **THEN** access is denied until the supporter reactivates, restoring `escrow ≥ payable`
  (a `pull` cannot restore funding: settling advances both the payment `m·amount` and the clock
  `m·period`, so the shortfall `escrow − payable` is unchanged — only reactivate closes it)

#### Scenario: Late txserver does not revoke access
- **GIVEN** a subscriber whose escrow covers the elapsed periods but whose last settlement is
  one period old
- **WHEN** they access gated content
- **THEN** access is granted (the supporter funded the elapsed periods)

#### Scenario: Partial funding does not restore access
- **GIVEN** a subscriber 5 periods in arrears whose escrow covers only 2
- **WHEN** they access gated content
- **THEN** access is denied (arrears are not forgiven by a partial payment)

#### Scenario: A stray send does not grant access
- **GIVEN** a subscription whose escrow is below `payable` but which has received a stray
  funds-category UTXO
- **WHEN** the subscriber accesses gated content
- **THEN** access is denied (only the co-created escrow counts)

### Requirement: Supporter actions (withdraw, reactivate)
The app SHALL expose `withdraw` (reclaim everything above what the supportee is still owed, minus
the seed, showing the earned periods that remain protected) and `reactivate` (only offered when the
sub is paused, showing the periods that will be waived, the amount the supportee will receive —
`escrow − seed` — and the per-period service fee).

#### Scenario: Withdraw preview
- **GIVEN** a supporter who funded 10 periods with 5 elapsed
- **WHEN** they open the withdraw action
- **THEN** the app shows the maximum reclaimable amount and the 5 periods retained for the
  supportee (the 1-unit seed is not reclaimable until cancel)

#### Scenario: Reactivate only when paused
- **GIVEN** an active (funded) subscription
- **WHEN** the supporter views the sub
- **THEN** the reactivate action is unavailable (it would waive arrears while funded)

#### Scenario: Reactivate preview shows the waiver
- **GIVEN** a paused subscription 2 periods in arrears
- **WHEN** the supporter opens the reactivate action
- **THEN** the app shows the periods that will be waived, the supportee payout (`escrow − seed`),
  the fresh period required, and the fee — so the supporter sees the cost of the fresh start

### Requirement: Supportee policy (auto-cancel)
The app SHALL expose an **opt-in auto-cancel policy** for supportees as a **channel-level setting**
(not a per-sub action): cancel paused subscriptions after X inactive periods; platform default: off.
The app SHALL show whether the policy is active and let the supportee change the setting. Individual
subscription cards SHALL NOT offer a per-sub auto-cancel action.

#### Scenario: Auto-cancel is configured per channel
- **GIVEN** a supportee with one channel
- **WHEN** they open the auto-cancel setting
- **THEN** the setting applies to every subscription in that channel, shows whether it is on, and can
  be changed in one place

#### Scenario: Auto-cancel warns before firing
- **GIVEN** a supportee with auto-cancel enabled after 3 inactive periods
- **WHEN** a subscription reaches 2 consecutive inactive periods
- **THEN** both parties are notified before the policy fires, and the supporter has a grace
  window to reactivate

#### Scenario: Auto-cancel refunds the supporter
- **GIVEN** an auto-cancel that fires on a lapsed subscription with a remaining balance
- **WHEN** the platform cancels it
- **THEN** the remaining balance is refunded to the supporter (cancel is authorized by any present
  party — supporter, supportee, or service — and a lapsed sub already satisfies the boundary gate)

### Requirement: Documentation (user manual + technical overview)
The app SHALL ship a **user manual** (how to create a channel, offer plans, subscribe, fund, cancel,
reactivate, and understand paused state) and a **technical overview** (the three-layer model, the
covenant state machine, the txserver, and the mutual-consent flow), both required for the
hackathon submission.

#### Scenario: Docs are reachable
- **GIVEN** the submission
- **WHEN** a judge looks for guidance
- **THEN** the user manual and technical overview are available from the repo and/or the app

## Test Requirements

- Component tests for wizard validation and action confirmations.
- E2E (Playwright, stretch): connect → create → dashboard → top-up on chipnet.
- Address/amount validation unit tests.
- Wrong-asset prevention: funding with the wrong asset is blocked before signing.
- Mutual-consent flow: propose → diff UI → counterparty signs → broadcast; rebuild after an
  intervening spend; expiry and revocation.
- Future-period coverage renders `floor(escrow / amount)`.

## Out of MVP Scope

Explicitly **not** in the MVP (kept here so the boundary is unambiguous):

- **Discovery / browse / search creators** — no marketplace browse in MVP.
- **Content upload** (images, video, PDF, audio) + storage/CDN/moderation — content gating is
  demoed, but uploading/hosting content is post-MVP.
- **Levels / benefits hierarchy + replication** (global > channel > level > plan; vertical and
  horizontal replication).
- **Messages** (supporter → supportee, supportee → supporters), **credits** (CashToken-based),
  **multi-channel**.
- **NFT account / username / login** — the MVP uses an off-chain account.
- **Email / Telegram / WhatsApp notifications** — MVP is in-app + webhook only.
- **Platform stats, metrics, graphics, export** (TVL, volume, active/historic subs & channels,
  total paid; earnings graphs; Excel export).
- **Batch operations** (multi-sub actions in one signature). Note: batched `pull`/`withdraw` need a
  small contract change (the shared `settle()` writes the supportee payment and service fee at
  **fixed output indices**, so N settles in one tx collide), while batched cancel/fund/setPkh/
  modify may not — see the contract spec; no contract change is written here.
- **XO templates** (Pattern B trusted signing).
- **Fiat on-ramp** — post-MVP via a p2p marketplace integration (not building one).
- **i18n**.
- **Trial / free first period / coupons / gift-a-subscription**.
- **Sub to an unregistered supportee** (bare pkh, no benefits) — listed as MVP-stretch in the raw
  requirements; treated as post-MVP here.
- **FundMe / campaign integration** (sub payouts to an active campaign; offer campaign contributors
  a sub).
- **Custom donation** as a distinct flow (beyond creating a sub from a plan).

## Pending Inputs / Open Questions

- Branding/assets integration (logo files exist in repo root).
