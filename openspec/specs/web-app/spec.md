# web-app Specification

## Purpose
The web app is the user-facing half of RecurrentPay.Cash: a Next.js application that connects a
BCH wallet (WizardConnect), creates subscriptions, runs the user-driven covenant actions, and
shows the dashboard, plan discovery, and notifications. The txserver is a convenience for reads,
coordination, and relay — never a gatekeeper. Created by archiving change add-app-side-tx.

## Requirements

### Requirement: App-side build, sign and broadcast
The web app SHALL build every user-driven covenant transaction itself with the shared builder
(`packages/shared`: `readCovenant`/`readOracleCovenant` → `plan*` → `buildAction`), sign it via
WizardConnect, and broadcast the signed tx itself. It SHALL NOT call a txserver `prepare/*`
endpoint, export an unsigned tx from the server, or rely on a server-side signer or fee estimate.

The app SHALL run the creation flow (carrier + creation), the user actions (`fund`, `withdraw`,
`reactivate`, `cancel`, `scheduleCancel`, `unscheduleCancel`, `setPkh`), and the
two-signature flows (`modify`, `migrate`) it can build for a pending proposal — but each party
still signs their own input.

#### Scenario: Creation without a prepare call
- **GIVEN** a connected wallet and a completed creation wizard
- **WHEN** the user creates a subscription
- **THEN** the app builds, signs, and broadcasts the carrier and creation transactions itself

#### Scenario: A user action runs entirely in the app
- **GIVEN** a live subscription and a connected wallet
- **WHEN** the user funds, withdraws, or reactivates it
- **THEN** the app reads the covenant UTXOs over Electrum WebSocket, builds the tx with the
  shared builder, the wallet signs it, and the app broadcasts it — no `prepare/*` round-trip

#### Scenario: Two-signature actions stay two-signature
- **GIVEN** a pending `modify` or `migrate` proposal
- **WHEN** the app drives the flow
- **THEN** it builds the tx with **both** parties' presence inputs, signs only its own, and hands
  the partially-signed tx back — it never broadcasts a two-signature tx alone, and the
  counterparty's signature is still required before it is relayed

### Requirement: Electrum over WebSocket (our own server)
The app SHALL read UTXOs and the chain tip, and broadcast transactions, through **Electrum over
WebSocket** (`@electrum-cash/web-socket`), connecting to **our own** Electrum server (Fulcrum)
fronted by a WebSocket↔TCP proxy in `docker-compose`. The app SHALL NOT use a public external
Electrum-WS server.

#### Scenario: UTXOs and tip read over WSS
- **GIVEN** a connected wallet
- **WHEN** the app needs the wallet's or the covenant's UTXOs (or the tip)
- **THEN** it reads them over the WSS connection to our own proxied Electrum server

#### Scenario: Broadcast over the same WSS connection
- **GIVEN** a signed transaction
- **WHEN** the app broadcasts it
- **THEN** it sends `blockchain.transaction.broadcast` over the same WSS connection and receives
  the txid

#### Scenario: No public external Electrum server
- **GIVEN** the app's chain configuration
- **WHEN** the Electrum endpoint is resolved
- **THEN** it is our own proxied server, never a public third-party Electrum-WS endpoint. The dev
  default is the local `websockify` proxy (`ws://localhost:50003`; 50002 is Fulcrum's TLS port),
  and `NEXT_PUBLIC_ELECTRUM_WSS_URL` overrides it (documented in `.env.example`).

### Requirement: Client-side fee
The app SHALL compute the fee client-side at the constant **1 sat/byte** (shared `FEE_RATE`), with
the one-step change/dust decision of the shared builder. No server-side fee estimate SHALL exist.

#### Scenario: The built tx is byte-identical to a server build
- **GIVEN** the same subscription state, action, and inputs
- **WHEN** the app and the txserver build the transaction
- **THEN** the unsigned transactions (and the fee/change) are identical

### Requirement: The txserver keeps the autonomous actions
The app SHALL NOT attempt the actions that run without a party online (auto-pull, scheduled cancel
at the boundary, auto-cancel). Those remain server-side; the app only schedules and observes them.

#### Scenario: Scheduled cancel shows the delegated broadcast
- **GIVEN** a mid-period cancel the user schedules in the app
- **WHEN** the boundary arrives
- **THEN** the txserver broadcasts the cancel and the app reflects it on 0-conf

### Requirement: No party key in the txserver
Every transaction the app signs SHALL be signed in the wallet (WizardConnect); the txserver SHALL
never hold, request, or receive a party's private key. The mutual-consent relay only accepts the
**signed** tx (verified + broadcast).

#### Scenario: The relay never receives a key
- **GIVEN** an app driving a two-signature flow
- **WHEN** it relays the signed tx to the txserver
- **THEN** only the signed hex is sent — no key material, and the server never re-signs
