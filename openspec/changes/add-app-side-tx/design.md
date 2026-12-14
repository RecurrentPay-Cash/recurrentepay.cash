## Context

See `proposal.md` — Why. Today the web app uses a prepare/relay loop: `apps/web/lib/actions.ts`
and `creation-flow.ts` call txserver `prepare/*` endpoints, the txserver builds the unsigned tx
with P2PKH placeholders, the wallet signs via WizardConnect, and the app relays the signed tx to a
`broadcast/*` endpoint. The shared builder already exists for creation
(`packages/shared/src/creation.ts`: `buildCarrier`, `buildCreation`, `stateCategoryFromCarrier`,
`validateCreationInvariants`). 

**Browser chain access.** Browsers cannot open raw TCP, but they **can** speak **Electrum over
WebSocket** — the pattern the Cashonize wallet uses via `@electrum-cash/web-socket`. Our Electrum
server (Fulcrum) serves TCP/TLS; we front it with a **WebSocket↔TCP proxy** so the app can reach it
over WSS. The app points at **our own** proxied Electrum endpoint — **never** a public external
Electrum-WS server.

## Goals / Non-Goals

**Goals:**
- One tx builder in `packages/shared`, used by the app and the txserver.
- The app builds, signs, and broadcasts covenant actions itself.
- Fewer round-trips; the wallet signs what the app built.
- Remove the txserver from the read and broadcast path (direct Electrum-over-WSS).

**Non-Goals:**
- A server-side chain bridge (dropped — the app talks Electrum over WSS directly).
- Moving the autonomous actions (auto-pull, scheduled cancel, auto-cancel) off the server.
- Two-signature actions (`modify`, `migrate`) becoming one-signature — each party still signs.

## Decisions

### D1. Shared builder is the single source

Extend `packages/shared` from the creation builder to a full builder for every action. The app and
the txserver both call it. Rationale: one implementation, no drift; the app can build what it
signs. Alternative rejected: a separate app-only builder (duplicate logic, drift).

### D2. Electrum over WebSocket to our own server

The app reads UTXOs/tip and broadcasts via `@electrum-cash/web-socket`, connecting over WSS to **our
Electrum server**, fronted by a WebSocket↔TCP proxy (e.g. `websockify`) in `docker-compose`.

- **Our server only.** The endpoint is the platform's proxied Fulcrum. **Do NOT point at a public
  external Electrum-WS server** — that would add an untrusted third party and a foreign data source.
- Rationale: removes the server from the read/broadcast path; matches the proven Cashonize pattern;
  the app gains build+sign+broadcast with no server-side tx builder.
- Alternative rejected: a thin server chain-query/broadcast bridge (keeps the server as the chain
  gateway — contradicts the "server is a convenience, not a gatekeeper" goal).

### D3. Broadcast over the same Electrum WebSocket

The app broadcasts the signed tx via Electrum's `blockchain.transaction.broadcast` over the same
WSS connection. Rationale: one path, no server hop, no domain-endpoint round-trip.

### D4. The txserver keeps the autonomous actions

Auto-pull, scheduled cancel, auto-cancel, and the watcher remain server-side (they run without a
party online). The server's executors become thin callers over the shared builder over time.
Rationale: those actions are the server's reason to exist; the app cannot run them.

### D5. Two-signature actions stay two-signature

`modify` and `migrate` require both parties' presence; the app can build and drive the flow but each
party signs. Rationale: the contract requires both; delegation is impossible.

## Risks / Trade-offs

- **WS proxy infra** — the app needs a WSS endpoint in front of Fulcrum → Mitigation: a small
  `websockify` service in `docker-compose`; TLS terminated at the proxy. **Never a public external
  Electrum-WS server.**
- **Two builders during transition** — the txserver's executors and the app's builder coexist until
  the server migrates onto the shared builder → Mitigation: land the shared builder first, migrate
  the app, then the server.
- **Electrum-server trust** — the app trusts our Electrum server's UTXO/tip data → Mitigation: it is
  our own server; the wallet signs the tx, so a lying server cannot steal, only mislead into an
  invalid tx (which fails).
- **WebSocket client in the app** — new client code + reconnect handling → Mitigation: use
  `@electrum-cash/web-socket` (battle-tested) rather than a hand-rolled client.
- **WizardConnect signing is per-tx** — N actions = N signature prompts; a single tx with N
  inputs/outputs = one prompt → Mitigation: build batched txs where the contract allows (see
  `add-batch-actions`).

## Migration Plan

1. Extend `packages/shared` with the full builder; keep `creation.ts` as-is.
2. Add the `websockify` proxy in front of Fulcrum in `docker-compose`; the app gains a
   `@electrum-cash/web-socket` client pointed at it.
3. Migrate the app's `actions.ts`/`creation-flow.ts` to build/sign/broadcast over WSS.
4. Migrate the txserver's executors onto the shared builder.
5. Remove the `prepare/*` endpoints (YAGNI — recoverable from git history).

## Resolved questions

- **Chain access (resolved).** Direct **Electrum over WebSocket** (`@electrum-cash/web-socket`)
  against **our own** Fulcrum fronted by a WS proxy. No server chain bridge; no public external
  Electrum-WS server. Reads (`blockchain.scripthash.listunspent` etc.) and broadcast
  (`blockchain.transaction.broadcast`) both over the same WSS connection.

- **Broadcast shape (resolved).** Same WSS connection as reads — no `NetworkProvider`
  `sendRawTransaction` bridge, no watcher change. (The txserver keeps using its own
  `NetworkProvider.sendRawTransaction` for the autonomous actions; that is server-internal and
  unchanged.)

- **Fee (resolved).** Fee rate is the BCH standard **constant 1 sat/byte** (a named `FEE_RATE`
  constant, mirroring the txserver's `feeRate` default). The fee is `size × rate`, computed **in the
  shared builder** — no server-side fee endpoint. The change-output decision is **one step**, not
  iterative (the change output's size is constant regardless of its value):

  ```
  fee_with    = ceil(size(base + change) × rate)
  fee_without = ceil(size(base)        × rate)
  useChange   = (in − out − fee_with) >= DUST
  fee         = useChange ? fee_with : fee_without
  change      = useChange ? (in − out − fee) : 0
  ```

  The builder SHALL use CashScript's `addBchChangeOutputIfNeeded({ to, feeRate })` (what the
  txserver already uses) so the app and the server produce **identical** tx/change/fee — one
  behavior, no drift. A `DUST` guard prevents a sub-dust change output (decide using the
  **with-change** fee).
