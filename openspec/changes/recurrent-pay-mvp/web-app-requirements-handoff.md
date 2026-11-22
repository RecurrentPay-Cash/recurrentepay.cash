# Web App — Requirements Handoff

**Change:** `openspec/changes/recurrent-pay-mvp/`
**Affects:** `specs/web-app/spec.md`
**Status:** Draft — surfaced during the txserver requirements discussion; awaiting review.

These are the web-app requirements that came up while refining the txserver spec. They are
**web-app** concerns (the app must do them), not txserver concerns. Fold them into
`specs/web-app/spec.md`.

---

## 1. Scheduled cancel: the app requests, it does NOT build

### Problem

The web-app spec currently implies the app builds and holds the cancel
(`"the cancel is built with nLockTime = boundary and broadcast at the boundary"`). That is wrong:
the **txserver** holds the schedule and rebuilds the cancel fresh at the boundary — a pre-signed
transaction is invalidated by any intervening spend (see txserver spec § Scheduled cancellation).

### Requirement

The app SHALL **request** a scheduled cancel through the txserver API and SHALL NOT build or hold a
cancel transaction itself. It SHALL:

- send the schedule request (authenticated as a party — see § 2);
- display the pending scheduled cancel on the sub (with the boundary time);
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
- **THEN** the app reflects the canceled state (via the txserver, 0-conf — see § 5)

---

## 2. API authentication proof

### Requirement

The app SHALL prove control of a party's pkh for every state-mutating or subscription-listing call
(schedule/revoke a cancel, set the auto-cancel policy, read notifications, list subscriptions) —
either by a wallet signature over a server-issued challenge, or by a session established at
WizardConnect connection. Reads SHALL be scoped to the authenticated pkh.

#### Scenario: Unauthenticated action blocked in the UI

- **GIVEN** a user with no connected/verified wallet
- **WHEN** they attempt a state-mutating action
- **THEN** the app prompts them to connect and prove ownership before sending the request

---

## 3. Creation builder invariants

### Requirement

The app SHALL build creation transactions that satisfy the genesis invariants the txserver
validates:

- exactly one state NFT of the category, with the **`mutable`** capability;
- **no `minting`** NFT of the state category;
- the escrow **co-created** with the state NFT (same transaction) and locked to the covenant script;
- escrow funded with **at least `amount + seed`** (one period plus the 1-unit seed).

#### Scenario: The wizard satisfies the validator

- **GIVEN** any creation the wizard produces
- **WHEN** the txserver validates the genesis transaction
- **THEN** it passes (one `mutable` state NFT, no `minting` NFT, co-created escrow ≥ `amount + seed`,
  locked to the covenant script)

---

## 4. Service-key (kill switch) disclosure

### Requirement

The app SHALL disclose, where cancel is explained, that the platform holds the platform **service
key** and **can unilaterally cancel a subscription** (the design's kill switch). This SHALL appear
in the cancel card / terms — not buried in a footnote.

#### Scenario: Disclosure on the cancel card

- **GIVEN** a user opening the cancel explanation
- **WHEN** the card is shown
- **THEN** it states that the platform can cancel the subscription on the parties' behalf (service
  key), in addition to the user-initiated paths

---

## 5. 0-conf display — update state, treat it as final

### Requirement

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

---

## Cross-references

- `specs/txserver/spec.md` § Platform authorization (service address) — the kill switch the app
  discloses (§ 4).
- `specs/txserver/spec.md` § Scheduled cancellation (delegated broadcast) — the server builds the
  cancel; the app only requests/revokes (§ 1).
- `specs/txserver/spec.md` § Genesis validation on discovery — the invariants the app builder must
  satisfy (§ 3).
- `specs/txserver/spec.md` § API for web app — the auth proof the app must produce (§ 2).
- `specs/txserver/spec.md` § Covenant watching (0-conf) — the source of the display rule (§ 5).
