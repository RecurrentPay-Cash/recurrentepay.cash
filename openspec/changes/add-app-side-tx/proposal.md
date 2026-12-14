# Proposal: App-side transaction generation

## Why

Today the txserver builds every unsigned transaction: the web app calls `prepare/*`, the txserver
returns an unsigned tx with P2PKH placeholders, the wallet signs, and the app relays the signed tx
back to the txserver to broadcast. That is a lot of round-trips, and the wallet signs a tx the app
did not itself construct.

Browsers cannot open raw TCP, but they **can** speak Electrum over **WebSocket** — the pattern the
Cashonize wallet uses (`@electrum-cash/web-socket`). So the app can talk to **our own Electrum server
directly over WSS**, removing the txserver from both the read and the broadcast path. (We front our
Electrum/Fulcrum with a WebSocket↔TCP proxy; we do **not** point at a public external Electrum-WS
server.) Moving tx **generation** to the app then removes the **unsigned-tx export** and the
server-side chain bridge entirely.

The shared builder (`packages/shared/src/creation.ts`, already landed with the dapp) is the natural
home for the full tx builder, used by **both** the app and the txserver. This is a birth decision:
doing it now avoids a retrofit later.

## What Changes

- **Shared tx builder** — extend `packages/shared` from the creation builder to a full builder for
  every covenant action (`pull`, `fund`, `withdraw`, `reactivate`, `modify`, `setPkh`, `migrate`,
  `cancel`, `scheduleCancel`/`unscheduleCancel`), so the app and the txserver build from one source.
- **App-side build + sign + broadcast** — the app builds the tx with the shared builder, signs via
  WizardConnect, and **broadcasts directly** to our Electrum server over WebSocket.
- **Electrum-over-WebSocket** — the app reads UTXOs/tip and broadcasts through `@electrum-cash/web-socket`
  against **our own** Electrum server (fronted by a WS proxy), never a public external Electrum-WS
  server. No bridge and no server-side fee estimate (the fee is computed client-side, 1 sat/byte).
- **Txserver keeps the autonomous actions** — auto-pull, scheduled cancel, auto-cancel, and the
  watcher stay server-side. The server's executors become thin callers over the shared builder
  over time.

## Capabilities

### New Capabilities
- `app-tx-generation`: the web app builds, signs, and broadcasts covenant transactions itself using
  the shared builder, and reaches the chain via Electrum over WebSocket (our own server), instead of
  receiving unsigned txs from the txserver or routing through a server chain bridge.

### Modified Capabilities
- `txserver`: the domain `prepare/*` endpoints are **removed** (the app builds itself; unused code is
  YAGNI — recoverable from git history if ever needed).

## Impact

- **Affected code:**
  - `packages/shared/src/` — the full tx builder (extend `creation.ts`; new modules per action).
  - `apps/web/lib/` — `creation-flow.ts`, `actions.ts`, `use-action.ts` switch from prepare/relay to
    build/sign/broadcast; new `@electrum-cash/web-socket` client pointing at our Electrum server.
  - `apps/txserver/src/api/` — remove the `prepare/*` endpoints.
  - `docker-compose` — add a WebSocket↔TCP proxy (e.g. `websockify`) in front of our Fulcrum so the
    app can reach it over WSS. **No public external Electrum-WS server.**
- **Affected specs:** `openspec/specs/txserver/spec.md`, `openspec/specs/web-app/spec.md`.
- **Linked Taiga stories:** Epic #4 (ref 53) — US #50–#55 (refs 54–59). Related future change: US #56 (ref 60, `add-electrum-failover`).
- **Depends on:** the shared creation builder (already on `develop`).
