# Off-Chain Data Model — Requirements

The **off-chain platform layer**: the entities the txserver persists in Postgres and the web app
reads/writes. None of this exists on-chain — the covenant has no concept of channel, plan, level,
or benefit. This spec is referenced by the web-app spec (client behavior) and the txserver spec
(persistence, relay, notifications).

> **Why a separate spec (not a section in `web-app/spec.md`).** The data model is shared by two
> layers — the txserver owns persistence and the relay; the web app owns the UI over it. Putting it
> in the web-app spec would imply the client owns the schema. A dedicated `off-chain-data` spec
> keeps the ownership boundary explicit and gives the txserver a stable reference. It is a
> **proposal-phase artifact**; the txserver spec remains the authority for txserver behavior, and
> this file only defines the entities and their invariants.

## ADDED Requirements

### Requirement: Account
The platform SHALL persist an **off-chain account** for the MVP: a user record that owns a channel
and its plans, and links to their subscriptions. The account SHALL NOT be an on-chain NFT/username
account (post-MVP); wallet identity remains the on-chain authority for every covenant action.

#### Scenario: Account owns a channel
- **GIVEN** a registered user
- **WHEN** they create a channel
- **THEN** the channel is linked to their account, and only they may edit it

#### Scenario: Account is not authority
- **GIVEN** an account linked to a subscription
- **WHEN** an on-chain action is taken
- **THEN** authorization comes from the connected wallet's presence, not the account record

### Requirement: Channel
The platform SHALL persist a **channel**: `id`, `ownerAccountId`, `title`, `cover`, `description`,
`payoutAddress` (the supportee pkh), `offeredAssets` (BCH and/or token), `defaultMode` (A/B),
`createdAt`, `updatedAt`. For the MVP a creator SHALL have **one** channel (multi-channel is
post-MVP).

#### Scenario: Channel drives creation defaults
- **GIVEN** a channel with `offeredAssets = [BCH, PUSD]` and `defaultMode = B`
- **WHEN** a supporter creates a subscription from one of its plans
- **THEN** the wizard offers only the channel's assets and uses the channel's default mode

### Requirement: Plan
The platform SHALL persist a **plan** (an off-chain template) per channel: `id`, `channelId`,
`title`, `description`, `amount`, `period`, `asset`, `benefits` (a text list), `visible`
(soft-delete/hide flag), `createdAt`, `updatedAt`. Plans SHALL be **soft-deleted/hidden**, never
hard-deleted — a hard delete would orphan live subscriptions created from the plan. A plan SHALL
NOT be referenced on-chain. Mode is a **channel-level** default (not a plan field) for the MVP.

#### Scenario: Hidden plan keeps live subs valid
- **GIVEN** a plan with live subscriptions
- **WHEN** it is hidden (`visible = false`)
- **THEN** it disappears from discovery but the linked subscriptions remain valid and visible

#### Scenario: Plan is a template only
- **GIVEN** a plan
- **WHEN** a subscription is created from it
- **THEN** the plan's fields seed the wizard and a link row is written; the covenant carries the
  subscription's own terms and never references the plan

### Requirement: Benefits
The platform SHALL persist **benefits** as off-chain text associated with a plan (a simple list for
the MVP; levels/hierarchy/replication are post-MVP). Because benefits are off-chain, "benefits do
not change for the current period" SHALL be enforced as a **platform policy** — applied only to
periods not yet paid or escrowed — and SHALL NOT be presented as a contract guarantee.

#### Scenario: Benefit change is a platform policy
- **GIVEN** a supportee who edits a plan's benefits
- **WHEN** the change is saved
- **THEN** it applies to future periods only (platform policy), and affected supporters are
  notified so they can keep or cancel their sub

### Requirement: Subscription link
The platform SHALL persist a **subscription link** row joining an on-chain subscription to its
off-chain context: `subscriptionId` (the state-NFT category), `channelId`, `planId` (nullable — a
sub created from scratch has none), `supporterAccountId` (nullable — a supporter may be
unregistered), `createdAt`. The link SHALL be the join the app uses to group a supportee's subs per
plan and to render plan context on a subscription.

#### Scenario: Group subs per plan
- **GIVEN** a supportee with several subs created from the same plan
- **WHEN** they view the plan
- **THEN** the platform returns those subs grouped by the link's `planId`

#### Scenario: Scratch sub has no plan
- **GIVEN** a subscription created without a plan
- **WHEN** its link is written
- **THEN** `planId` is null and the sub is still fully functional

### Requirement: Mutual-consent proposal
The platform SHALL persist a **pending proposal** for `modify`/`migrate`: `id`,
`subscriptionId`, `initiatorAccountId`, `counterpartyAccountId`, `kind` (`modify` | `migrate`),
`proposedTerms` (new amount/period, or new asset/oracle), `status` (pending | signed | broadcast |
expired | revoked | rejected | void), `createdAt`, `expiresAt` (default `createdAt + 24h`,
configurable). The
proposal SHALL be **rebuilt at signing time**, never stored as raw signed bytes, and SHALL be void
if the subscription is spent by anything else first.

#### Scenario: Proposal lifecycle
- **GIVEN** a proposal in `pending`
- **WHEN** the counterparty signs and the txserver broadcasts
- **THEN** the status moves to `broadcast`, and both parties are notified

#### Scenario: Stale proposal is not replayed
- **GIVEN** a proposal and an intervening covenant spend
- **WHEN** the counterparty signs
- **THEN** the app rebuilds the tx against current outpoints (the stored bytes would be invalid),
  and the proposal is `void` if the sub is already terminated

### Requirement: Off-chain metadata is never authoritative
The platform SHALL treat every off-chain entity as **metadata**: the chain is the source of truth
for subscription terms and status. A discrepancy (e.g. a plan edited after creation, a hidden
channel) SHALL NOT alter a live subscription's on-chain terms.

#### Scenario: Chain wins on conflict
- **GIVEN** an off-chain record that disagrees with the covenant's commitment
- **WHEN** the app renders a subscription
- **THEN** the on-chain values win; off-chain data supplies context (title, plan, benefits) only
