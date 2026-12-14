## Purpose

The web app builds, signs, and broadcasts covenant transactions itself, using a shared builder in
`packages/shared`, and reaches the chain via Electrum over WebSocket against our own server. This
removes the unsigned-tx export from the write path and the txserver from the read/broadcast path,
while the txserver keeps the autonomous actions.

## ADDED Requirements

### Requirement: Shared transaction builder

A single transaction builder SHALL live in `packages/shared` and SHALL be used by both the web app
and the txserver. It SHALL build every covenant action (`pull`, `fund`, `withdraw`, `reactivate`,
`modify`, `setPkh`, `migrate`, `cancel`, `scheduleCancel`, `unscheduleCancel`) plus the creation
flow (carrier + creation), from the same code.

#### Scenario: The app and the server build the same transaction

- **GIVEN** the same subscription state and the same action
- **WHEN** the app and the txserver each build the transaction with the shared builder
- **THEN** the two unsigned transactions are byte-identical

### Requirement: Fee and change decision

The shared builder SHALL compute the fee client-side at the constant **1 sat/byte** (`FEE_RATE`)
and SHALL decide the BCH change output in **one step** with a dust guard, using
`addBchChangeOutputIfNeeded({ to, feeRate })`. There SHALL be no server-side fee estimate.

#### Scenario: Sub-dust change is absorbed into the fee

- **GIVEN** a build whose remaining surplus after the with-change fee is below the dust limit
- **WHEN** the builder decides the change output
- **THEN** no change output is added, the surplus is absorbed into the fee, and the app and the
  server produce the identical tx/change/fee

### Requirement: App-side build, sign, and broadcast

The web app SHALL build the transaction with the shared builder, sign it via WizardConnect, and
broadcast it directly over the Electrum WebSocket connection, without receiving an unsigned
transaction from the txserver's domain API.

#### Scenario: The app creates a subscription without a prepare call

- **GIVEN** a connected wallet
- **WHEN** the user completes the creation wizard
- **THEN** the app builds the carrier and creation transactions, signs both, and broadcasts them
  over Electrum WebSocket, without calling a `prepare/*` endpoint

#### Scenario: The app performs a fund action itself

- **GIVEN** a live subscription
- **WHEN** the user funds it
- **THEN** the app builds the fund transaction, the wallet signs it, and the app broadcasts it over
  Electrum WebSocket

#### Scenario: The app withdraws, reactivates, or cancels without a prepare call

- **GIVEN** a live subscription and a connected wallet
- **WHEN** the user withdraws the unearned remainder, reactivates a paused sub, or cancels
- **THEN** the app reads the covenant UTXOs, builds the tx with the shared builder, the wallet
  signs, and the app broadcasts it over Electrum WebSocket — no `prepare/*` round-trip

### Requirement: Electrum over WebSocket (own server)

The app SHALL read UTXOs/tip and broadcast through **Electrum over WebSocket**
(`@electrum-cash/web-socket`), connecting to **our own** Electrum server fronted by a WebSocket↔TCP
proxy. The app SHALL NOT use a public external Electrum-WS server.

#### Scenario: The app reads UTXOs over WebSocket

- **GIVEN** a connected wallet
- **WHEN** the app needs the wallet's UTXOs to build a transaction
- **THEN** it reads them over the Electrum WebSocket connection to our own server

#### Scenario: The app broadcasts over WebSocket

- **GIVEN** a signed transaction
- **WHEN** the app broadcasts it
- **THEN** it sends `blockchain.transaction.broadcast` over the same WebSocket connection and
  receives the txid

#### Scenario: No public external Electrum server

- **GIVEN** the app's chain configuration
- **WHEN** the Electrum endpoint is resolved
- **THEN** it is our own proxied server, never a public third-party Electrum-WS endpoint

### Requirement: The txserver keeps the autonomous actions

The txserver SHALL continue to run the actions that require no party online: auto-pull, scheduled
cancel, auto-cancel, and the chain watcher. These SHALL NOT move to the app.

#### Scenario: An auto-pull runs without the app

- **GIVEN** a due subscription and no app session
- **WHEN** the pull is due
- **THEN** the txserver builds and broadcasts the pull

### Requirement: Two-signature actions remain two-signature

`modify` and `migrate` SHALL require both parties' signatures; the app MAY build and drive the
flow but SHALL NOT reduce them to one signature. When the app drives it, the client-built tx is
relayed by the txserver (verified + broadcast) — the relay never builds or signs.

#### Scenario: Modify requires both parties

- **GIVEN** a pending terms change
- **WHEN** the app drives the modify flow
- **THEN** both the supporter and the supportee sign before the transaction is broadcast
