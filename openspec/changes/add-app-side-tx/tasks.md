## 1. Shared builder

- [x] 1.1 Extract the tx-building helpers from the txserver executors and the app into
  `packages/shared/src/` (per-action modules), and verify the shared tests pass
- [x] 1.2 Add a parity test: the app path and the txserver path build byte-identical unsigned txs
  for the same state + action, and verify it passes
- [x] 1.3 Keep `creation.ts` as the creation builder and verify the existing creation tests pass
- [x] 1.4 Add a `FEE_RATE = 1` constant and a one-step change decision (dust guard, decide using the
  with-change fee) using `addBchChangeOutputIfNeeded`; verify the app and server produce identical
  tx/change/fee

## 2. Electrum over WebSocket (own server)

- [x] 2.1 Add a WebSocket↔TCP proxy (e.g. `websockify`) in front of our Fulcrum in `docker-compose`
  and verify the app can reach it over WSS (**no public external Electrum-WS server**)
- [x] 2.2 Add the `@electrum-cash/web-socket` client in `apps/web/lib/` (connect, list UTXOs, tip)
  pointed at our proxied server, and verify it against the local proxy
- [x] 2.3 Verify `blockchain.transaction.broadcast` over the same WSS connection returns the txid

## 3. App-side build/sign/broadcast

- [x] 3.1 Migrate `creation-flow.ts` to build → sign → broadcast over Electrum WebSocket (no
  `prepare/*`) and verify the creation flow test passes
- [x] 3.2 Migrate `actions.ts`/`use-action.ts` to build → sign → broadcast over the WebSocket and
  verify the action tests pass

## 4. Txserver on the shared builder

- [x] 4.1 Migrate the token pull/withdraw/reactivate executors onto the shared builder and verify
  the txserver tests pass
- [x] 4.2 Remove the `prepare/*` domain endpoints **and** the relay `POST /proposals/:id/prepare`
  route (the app builds the mutual tx itself; the relay keeps propose/broadcast/revoke/list and
  never returns an unsigned tx), remove their tests, and verify no app code calls them

## 5. Specs

- [x] 5.1 Update `openspec/specs/txserver/spec.md` (remove the prepare/relay surface) and
  `openspec/specs/web-app/spec.md` (app-side build/sign/broadcast + Electrum-over-WSS), and verify
  `openspec validate add-app-side-tx`

## Notes

- The **oracle pull** still assembles by hand in `oracle-pull-executor.service.ts`; it is **not**
  on the shared builder, so the byte-parity test does **not** cover the oracle pull path (only the
  token pull and the app paths). Moving the oracle executors onto `planOracle*` is a follow-up.
