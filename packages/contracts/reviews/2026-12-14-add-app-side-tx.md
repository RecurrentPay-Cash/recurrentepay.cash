# Code Review: add-app-side-tx — app-side build / sign / broadcast over Electrum WebSocket

**Date**: 2026-12-14
**Reviewer**: OpenCode Reviewer Agent
**Scope**: full diff of `feature/app-tx-generation` vs `develop` (tracked + untracked), reviewed
against `openspec/changes/add-app-side-tx/{proposal,design,tasks}.md`,
`specs/app-tx-generation/spec.md`, `openspec/specs/txserver/spec.md`,
`openspec/specs/web-app/spec.md`.
Key modules read end-to-end: `packages/shared/src/covenant-output.ts` (+ test),
`apps/web/lib/electrum/*`, `apps/web/lib/{actions,actions-flow,creation-flow,use-action}.ts`,
`apps/txserver/src/pull/{sign-built,pull-executor.service,oracle-pull-executor.service}.ts`,
`apps/txserver/src/api/subscriptions.controller.ts`, `apps/txserver/src/relay/*`,
`docker-compose.yml`, `docker/*`.
**Mode**: Full report. Read-only on code. This report is the only file written.

**Verdict**: **approve-with-comments** — no correctness or security defect that can lose funds or
mislead a signer. The design's core promises (shared builder, own-server WSS, client-side 1 sat/B,
`prepare/*` removed from the domain API, autonomous actions stay server-side, two-signature stays
two-signature) all hold. Three comments are actionable before demo: one **contradiction between the
delivered code and the updated spec** (mutual-consent `prepare` route still exists), one **route
removal the app already depended on**, and one **dev endpoint that does not match compose**.

---

## Summary

The change does what it says: the web app now reads covenant UTXOs, plans, builds, signs and
broadcasts itself, through a single shared builder in `packages/shared`. The txserver keeps the
autonomous pulls and is reduced, for user actions, to a *relay* that accepts client-signed hex.
`prepare/*` domain routes are gone; the app's client no longer has prepare methods.

What I verified directly (not just by diff):

- **Shared builder parity** — `buildAction` is a pure function of plan + inputs + change + rate; it
  never calls the provider (`buildAction` tests assert identical bytes from an empty and a seeded
  provider, and a "two caller paths" parity test). The txserver pull executor and the app flow both
  call `planPull`/`planWithdraw`/… + `buildAction`. The oracle pull executor still has its own
  assembly (see Finding 4) but it is server-internal and unchanged in behaviour.
- **Change-input-once fix** — the builder adds caller inputs, then only adds `change` if its
  outpoint is not already among the caller inputs; it also reports it in `signableInputs` either
  way. This is correct and covered by the action-flow test (change input index 2, signable).
- **Fee / change** — `addBchChangeOutputIfNeeded({ to, feeRate })` with `FEE_RATE = 1`; placeholders
  are 107-byte P2PKH (worst case) so a signed tx never under-pays; dust walk test asserts a
  sub-dust surplus is absorbed, never emitted. The fee assertion in the first fee test is tautological
  (`x − 107 + 107 + 43`), but the second (dust walk) and the executor tests genuinely pin behaviour.
- **Oracle plan args fix** — `planOracleWithdraw`/`planOracleReactivate` take `oracleArgs` and pass
  them through to the unlocker, and the txserver test now drives the withdraw through those plans
  (`oracle-actions-api.test.ts`), which exercises the arg path.
- **`prepare/*` removal** — 7 domain `prepare` routes deleted from `subscriptions.controller.ts`;
  the dead `parseOracleInput`/`parseTokenInputs` helpers deleted with them. `/wallet/utxos` (a read)
  is retained and now unused by the action path — see Findings.

---

## Findings

### Important

**1. The mutual-consent `POST /relay/proposals/:id/prepare` route still returns an unsigned tx —
contradicts the updated specs.**

- `apps/txserver/src/relay/relay.controller.ts:109-127` → `MutualConsentService.prepare`
  (`apps/txserver/src/relay/mutual-consent.service.ts:199`) still rebuilds the tx and returns
  `unsignedHex` + `signableInputs` + `sourceOutputs` to a client. It is untouched by this change
  (`git diff develop -- relay.controller.ts` is empty).
- `openspec/specs/txserver/spec.md` (this change) now says: *"It … NEVER return[s] an unsigned tx to
  a client. There SHALL be no `prepare/*` endpoint."* and *"no unsigned-tx export."*
- In plain terms: the spec was tightened to "the server never hands out an unsigned tx", but the
  modify/migrate coordination path was left as-is. Either the spec text is too strong (it should
  scope the ban to *domain action* `prepare/*`, leaving the mutual-consent proposal template), or
  the route must migrate to app-side building. Pick one before archive; the code and the spec
  currently disagree.

**2. `POST /subscriptions/:stateCategory/migrate/prepare` was removed, and the app has no
app-side replacement for migrate/modify — the two-signature flow has no working prepare.**

- The `migrate/prepare` route was deleted from `subscriptions.controller.ts`; only
  `migrate/broadcast` and `oracle-migrate` remain (lines 266, 291).
- `apps/web/lib/actions-flow.ts` re-exports `planModify`/`planMigrate` but **does not** build or
  drive them; `runTokenAction` only supports `fund | withdraw | reactivate`.
- So for a mutual oracle `migrate`, nothing builds the unsigned tx anymore. The spec scenario
  ("Modify requires both parties" / "Two-signature actions stay two-signature") says the app "MAY
  build and drive" — MAY, so this is not a spec violation, but it *is* a functional regression
  introduced by this change: a capability that existed on `develop` is gone and not replaced.
  Either restore a builder for the mutual path or explicitly record migrate/modify as deferred.

**3. The app's default Electrum endpoint points at a port that is not the WebSocket proxy.**

- `apps/web/lib/config.ts:43` and `apps/web/lib/electrum/endpoint.ts:17` default to
  `ws://localhost:50002`.
- `docker-compose.yml` maps **50002 → Fulcrum's SSL/TLS port** and **50003 → websockify** (`command:
  ["50003", "fulcrum:50001"]`, `ports: 50003:50003`). `docker/websockify.md` correctly says
  `ws://localhost:50003`; the config, its test, and the compose comment (line 15) say 50002.
- Result: a fresh `docker compose up` + `pnpm dev` will try to speak a WebSocket handshake to a
  TLS-Electrum socket and fail with a confusing error. Fix the default (and `config.test.ts`, and the
  compose comment) to 50003, or align compose. Low blast radius, high dev-confusion cost.

### Minor

**4. `planOracle*` exists but only `withdraw` is exercised by the server tests; the oracle pull
uses its own assembly.**

- `planOracleReactivate`/`planOracleMigrate` have no caller in `apps/`; the oracle pull executor
  still assembles by hand (`oracle-pull-executor.service.ts:146-183`). That is the documented
  transition ("executors become thin callers … over time"), so not a defect — but it means the
  oracle path is *not* on the shared builder and therefore not covered by the byte-parity test. If
  anyone assumes "parity covers oracle too", they are wrong. Worth a line in `tasks.md`/design.

**5. Token `withdraw`/`reactivate`/`fund` build helpers on the server are now dead code.**

- `TokenActionsService.buildTokenWithdraw/Reactivate/Fund` and `OracleActionsService.buildOracleWithdraw/Reactivate`
  are still referenced only by tests after the route removal. `buildOracleMigrate` is still used
  (service-mode recovery + test). This is YAGNI-adjacent dead weight the proposal explicitly wanted
  removed; either delete them (and their tests) or keep them deliberately with a one-line comment
  saying why (parity fixtures).

**6. Change-input selection can double-spend the presence input.**

- `selectFeeInput` (`actions-flow.ts:207-220`) excludes the token and presence inputs by **object
  identity** (`new Set([...tokenInputs, ...presenceInput])`). That works as long as the caller passes
  the exact same `WalletUtxo` objects it later maps through `toSpendInput` — it does today — but it
  is fragile: a caller that copies the array or wraps UTXOs would re-add the same outpoint and the
  tx would be rejected at build/broadcast. Compare by `txid:vout` instead.

**7. `inputPathsFor` silently falls back to receive index 0 when it cannot map an input's pkh.**

- `actions.ts:154-164` returns `addressIndex ?? 0`. For an app-built tx this is almost always the
  primary receive address and fine; but if a wallet UTXO came from a non-standard path (or the
  change input's pkh is not in `addresses`), the wallet would be told to sign with the wrong key and
  fail confusingly. Prefer throwing "cannot map input N to a wallet path" over guessing 0.

**8. Broadcasting is not confirmed against the built txid.**

- `runTokenAction` returns whatever `chain.broadcast` reports; the Electrum client only validates the
  txid *shape* (`client.ts:164`). A buggy or hostile server could return a valid-looking but
  different txid. Since the builder already computes `built.txid` from the unsigned tx, comparing the
  broadcast result to `built.txid` would be a cheap consistency check (the creation flow already does
  this — `creation-flow.ts:215`).

**9. Docs drift inside `docker/`.**

- `app-tx-generation` default `ws://localhost:50002` vs `websockify.md` `ws://localhost:50003`
  (Finding 3) — pick one number everywhere.
- `apps/web/.env.example` does not list `NEXT_PUBLIC_ELECTRUM_WSS_URL`, so a deployer copying the
  example silently gets the (wrong) localhost default in production.

**10. Trust model of the Electrum server (acknowledgement, not a defect).**

- A lying server can return wrong UTXO values, a wrong tip, or refuse broadcasts. The client does
  validate shapes (`parseUnspent`, `parseTip`) and that the covenant UTXOs it returns actually lock to
  the covenant (`readCovenant` checks the state NFT is locked to `f(stateCategory)` and that the
  escrow is co-created). Everything the server returns flows into a tx the **wallet displays and
  signs**, and an invalid tx simply fails. So the design's claim ("a lying server can mislead, not
  steal") holds — provided signing is not blind. WizardConnect's prompt only shows "friendly" copy
  (`promptFor` in `actions-flow.ts`), not amounts; that is a wallet-side matter and out of scope,
  but the signer should see the amount it is paying.

---

## Spec compliance

| Requirement | Scenario | Evidence | Status |
|---|---|---|---|
| Shared builder, every action | app & server byte-identical | `covenant-output.ts`; parity tests in `test/covenant-output.test.ts:447-484` | Compliant (token); oracle plans unbuilt in app (F4) |
| Fee 1 sat/B, one-step change + dust | sub-dust absorbed | `fee.ts`, `buildAction:948`; dust-walk test `:412-443` | Compliant |
| App build+sign+broadcast | creation, fund, withdraw, reactivate, cancel | `creation-flow.ts`, `actions-flow.ts`; tests | Compliant for implemented actions; `cancel`/`schedule`/`setPkh` not wired in the UI |
| Electrum over WSS, own server | reads, broadcast, no public server | `electrum/*`, `endpoint.isOwnElectrumEndpoint`; tests | Compliant (with Finding 3 on the endpoint number) |
| Txserver keeps autonomous actions | auto-pull without app | `pull-executor.service.ts`, `oracle-pull-executor.service.ts` | Compliant |
| Two-signature stays two-signature | modify/migrate both sign | plan builders exist; app does not drive; mutual `prepare` still server-side | Compliant to letter, regressed capability (F1, F2) |
| `prepare/*` removed | no domain build route | controller diff | Compliant for `subscriptions/*`; **not** for `relay/proposals/:id/prepare` (F1) |

`tasks.md` shows all boxes checked. Box 4.2 ("no `prepare/*` route remains") is **not fully true**
because of the relay route — either uncheck it or fix Finding 1.

## Documentation coverage

Comments are unusually strong in this diff — every module header explains *why* (design decision
references, trust model, placeholders, fee payer). Inline docs match the code. The stale bits are the
`prepare` claims in `apps/web/components/dashboard-view.tsx:10` and the port number (F9). No missing
public-API docs.

## Positive notes

- The builder being a pure function, with the provider injected only to satisfy CashScript, is what
  makes app/server parity testable without a network — good design and well pinned.
- The `prepare` route removal is clean: helper parsers deleted, not just the route.
- Placeholder sizing is worst-case (107 B) so a signed tx never under-pays, and the dust decision is
  delegated to CashScript rather than re-implemented — the "same behaviour, no drift" goal.
- The change-input-once fix is correct and covered.

## Recommendations (priority order)

1. Resolve the mutual-consent contradiction (F1) and the migrate/modify regression (F2) — decide:
   either keep the relay `prepare` and narrow the spec wording, or move mutual building to the app.
2. Fix the Electrum dev default port to 50003 everywhere it appears (F3, F9) and add
   `NEXT_PUBLIC_ELECTRUM_WSS_URL` to `apps/web/.env.example`.
3. Delete or justify the now-dead server build helpers (F5); harden fee-input selection by outpoint
   (F6); throw instead of defaulting the input path to 0 (F7); compare the broadcast txid to the
   built txid (F8).

## Archive readiness (SDD)

**Ready to archive?**: **With conditions.** The spec delta is sound and the implementation matches
the four headline goals, but `tasks.md` 4.2 is not literally true (relay `prepare` survives) and the
updated `txserver`/`web-app` specs and the code disagree on "never return an unsigned tx". Fix the
wording or the route, then archive.
