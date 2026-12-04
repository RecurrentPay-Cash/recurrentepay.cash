# TxServer → Dapp Handoff — What the Web App Needs

**From:** dapp worktree (`~/Documentos/programacion/BCH/dapp`, branch `dapp`)
**To:** txserver worktree (`~/Documentos/programacion/BCH/txserver`, branch `tx-server`)
**Change:** `openspec/changes/recurrent-pay-mvp/`
**Status:** Blocking items marked **P0** (web cannot work without them). Everything else is **P1** (needed for the full demo path).

The web app is being wired to the txserver REST API. The contract below is what the web
client builds against. Endpoints already present in `develop` are marked ✅; everything else
is new and must be built in the txserver worktree.

> **Status (observed from the dapp worktree, 2026-11-22):** the `tx-server` branch commit
> `fa87111` implements §1–§4, §6, §7, §15, §16, and the notification read-state work (§8)
> plus the channel-level auto-cancel policy (§14) are present as uncommitted changes in that
> worktree. The full txserver suite passes with them (371 tests). Still pending: §17
> (`setPkh` prepare/broadcast) and §18.4 (server broadcast fallback).

---

## 0. TL;DR — what is missing

| # | Item | Priority | Why the web needs it |
|---|------|----------|----------------------|
| 1 | CORS for the web origin | **P0** | Browser calls the txserver directly (`NEXT_PUBLIC_TXSERVER_URL`) |
| 2 | Signed-challenge **transaction** auth (`/auth/challenge` + `/auth/session`) | **P0** | WizardConnect signs transactions, **not messages**; the current message-signature proof cannot be produced by a WizardConnect wallet |
| 3 | Wallet UTXO lookup by pkh/address | **P0** | The challenge tx must spend a real UTXO; funding/reactivate/withdraw input selection also needs it |
| 4 | Public `GET /offchain/channels/:id` (channel + visible plans) | **P0** | Channel/plan pages move off `lib/channels.ts` |
| 5 | `sourceOutputs` on every `*/prepare` response | **P1** | WizardConnect `signTransaction` requires `sourceOutputs` for each input |
| 6 | Token `fund` / `withdraw` / `reactivate` routes | **P1** | Currently only in the txserver worktree — must land in `develop` |
| 7 | Plan display denomination (`unit`) | **P1** | Web renders USD/XAU/PUSD/MUSD, not just `BCH`/`token` |
| 8 | Notification list + unread semantics | **P1** | Bell + inbox |
| 9 | `GET /offchain/channels` (public discovery list) | **P1** | The demo channel picker (channels 1 and 2) |

---

## 1. CORS (P0)

`main.ts` does not enable CORS. The web app talks to the txserver from
`http://localhost:3000` (dev) and the deployed web origin (prod).

**Need:** enable CORS with an allow-list from env, e.g.

```
CORS_ORIGINS=http://localhost:3000,https://recurrentpay.cash,https://demo.recurrentpay.cash
```

and `app.enableCors({ origin: allowList, credentials: false, methods: [...] })` before
`app.listen`. Bearer auth is used, so credentials are not required.

---

## 2. Signed-challenge **transaction** auth (P0)

### Why the current proof does not work

`POST /auth/challenge` + `POST /auth/session` verify a **Schnorr signature over
`sha256(utf8(challenge))`**. WizardConnect has **no generic message-signing method** (it signs
BCH transactions only). A WizardConnect wallet therefore cannot produce that signature.

### The proof the web app can produce

The dapp asks the txserver for a challenge **transaction** built from a UTXO owned by the
claimed pkh, has the wallet sign it, and returns the signed transaction. The tx is **never
broadcast** — it is only proof of key control.

### Flow

1. Wallet connects (WizardConnect) → dapp derives the receive pubkeys/pkh for indices `0..n`
   from the xpub (`pkh = hash160(pubkey)`).
2. `POST /auth/challenge`
   ```jsonc
   {
     "pkh": "20-byte pkh hex",
     "addresses": [
       { "address": "bchtest:q...", "index": 0 },
       { "address": "bchtest:q...", "index": 1 }
     ]
   }
   ```
   The server looks up a spendable UTXO at one of those addresses and returns:
   ```jsonc
   {
     "challenge": "32-byte hex nonce",
     "unsignedHex": "<hex of the unsigned challenge tx>",
     "sourceOutputs": [ /* one entry per input, WcSourceOutput */ ],
     "inputIndex": 0,
     "addressIndex": 1,            // which HD index the chosen UTXO belongs to
     "expiresAt": 1700000000
   }
   ```
   Challenge tx shape:
   - input `0` = the pkh UTXO (P2PKH), unlocking script **placeholder** (empty or a
     correctly-sized `<sig> <pubkey>` placeholder);
   - output `0` = the same pkh, `value − fee` (P2PKH) — the tx is never broadcast;
   - an `OP_RETURN` output carrying the challenge nonce (so the server can bind the signature
     to this challenge);
   - `nLockTime` may be `0`.
   - If the pkh has **no** spendable UTXO, return `409` with a clear code
     (`no-spendable-utxo`) so the UI can say "fund your wallet once to sign in".
3. The dapp signs with WizardConnect:
   ```ts
   manager.signTransaction({
     transaction: { transaction: unsignedHex, sourceOutputs, broadcast: false },
     inputPaths: [[inputIndex, "receive", addressIndex]],
   });
   ```
4. `POST /auth/session`
   ```jsonc
   { "pkh": "...", "challenge": "...", "signedTransaction": "<hex>" }
   ```
   Server verifies:
   - the signed tx still spends the same UTXO and contains the same challenge in the
     `OP_RETURN`;
   - input `0`'s unlocking script is `<64-byte schnorr sig> <33-byte compressed pubkey>`;
   - the signature verifies against the BCH sighash (`SIGHASH_ALL | FORKID | UTXOS` —
     the flags WizardConnect wallets enforce);
   - `hash160(pubkey) === pkh`.
   Returns the existing `{ token, pkh, expiresAt }`.
5. All existing `AuthGuard` routes work unchanged with the bearer token.

**Compatibility:** keep the existing message-signature proof too (it is harmless), and add
this transaction proof as an alternate path. The web app will use the transaction path.

**Out of scope but worth noting:** the dapp never broadcasts the challenge tx, so it cannot
be used to move funds; the fee is only implicit in the returned change output.

---

## 3. Wallet UTXO lookup (P0)

The web app has no indexer. It needs one read to (a) build the auth challenge and (b) select
inputs for `fund` / `reactivate` / `withdraw` / `modify` / `migrate`.

**Need:** an authenticated read (scoped to the caller pkh) — either

```
GET /wallet/utxos?address=<cashaddr>
```
or
```
GET /wallet/utxos?pkh=<hex>
```

returning, per UTXO:

```jsonc
{
  "txid": "…",
  "vout": 1,
  "satoshis": "1000",
  "lockingBytecode": "76a914…88ac",
  "address": "bchtest:q…",
  "token": { "category": "<hex>", "amount": "500000", "nft": null } // omitted for BCH
}
```

- Should reuse the Electrum/Fulcrum watcher (no new indexer).
- `pkh` form is preferable: the txserver computes P2PKH addresses for the pkh. But the dapp
  knows its HD indices; return the `address` so the app can map it to an `inputPaths` entry.

---

## 4. Public channel read (P0) and discovery (P1)

`GET /offchain/channel` is authenticated and owner-scoped. Public channel pages need a
read by id.

**Need (P0):**
```
GET /offchain/channels/:id          (public)
→ {
    id, title, cover, description, payoutAddress, offeredAssets, defaultMode,
    plans: [ { id, title, description, amount, period, asset, benefits, defaultMode,
               visible, unit } ]
  }
```
Only `visible` plans are returned. `404` for an unknown/hidden channel.

**Need (P1):**
```
GET /offchain/channels              (public)
→ [ { id, title, cover, description } ]
```
for the demo channel picker (channels 1 and 2). If the seed should produce the two demo
channels, update `DemoSeedService` so ids are stable (`1 = RecurrentPay.Cash`,
`2 = Alice`). Today the seed creates one "Demo Creator" channel.

---

## 5. `sourceOutputs` on prepare responses (P1)

WizardConnect's `signTransaction` needs `sourceOutputs` for every input. The prepare routes
(`withdraw/prepare`, `reactivate/prepare`, `migrate/prepare`, `*/fund/prepare`, token and
oracle variants) currently return `unsignedHex` + `signableInputs`, but the client also needs
the **source output** for each input (value, locking bytecode, token) and the mapping from
input index → signable entry.

**Need:** add to every prepare response:
```jsonc
{
  "unsignedHex": "…",
  "signableInputs": [ { "inputIndex": 1, "address": "bchtest:q…", "pathIndex": 0, ... } ],
  "sourceOutputs": [ /* one per tx input, in tx order (WcSourceOutput) */ ]
}
```
`sourceOutputs` must include the covenant input(s) as well (the wallet ignores non-signable
inputs, but `sourceOutputs` is positional and must cover them).

`signableInputs` must carry the **HD address index** (or the address) so the dapp can build
`inputPaths: [[inputIndex, "receive", addressIndex]]`.

---

## 6. Token action routes (P1)

The token `fund` / `withdraw` / `reactivate` prepare+broadcast routes exist only in the
txserver worktree (`token-actions.service.ts` + the `*-token/*` routes in
`subscriptions.controller.ts`). They must land in `develop` before the web can use them.

Expected routes (already sketched in that worktree):
```
POST /subscriptions/:id/fund-token/prepare
POST /subscriptions/:id/fund-token/broadcast
POST /subscriptions/:id/withdraw-token/prepare
POST /subscriptions/:id/withdraw-token/broadcast
POST /subscriptions/:id/reactivate-token/prepare
POST /subscriptions/:id/reactivate-token/broadcast
```
Oracle equivalents already exist (`withdraw/prepare|broadcast`, `reactivate/prepare|broadcast`,
`migrate/prepare|broadcast`, `oracle-migrate`).

Also needed for the web:
- **`fund` (token) is permissionless** — any party may call it; the web shows it only to the
  supporter today, but the route must accept the supporter's `funderInput`.
- The prepare responses must include `sourceOutputs` (§5).

---

## 7. Plan display denomination (P1)

The web renders plans in **display units** (`BCH`, `PUSD`, `MUSD`, `USD`, `XAU`), while the
txserver plan carries only `asset: "BCH" | "token"`. The mapping is lossy (an oracle plan can
be USD or XAU; a token plan PUSD or MUSD).

**Need:** add `unit` (and optionally `decimals`) to the plan read/write model, or add
`denomination: { unit, decimals, oracleUnderlying? }`. Reject unknown units. `amount` stays an
integer string in the plan's minor unit (as today).

If this is too invasive, return `asset` + `tokenCategory` + `oracleUnderlying` and let the web
map; but an explicit `unit` is simplest and matches `apps/web/lib/units.ts`.

---

## 8. Notifications (P1)

`GET /notifications` already exists. The web needs:

- a stable `id`, `type`, `subscriptionId`, `payload`, `createdAt`, `deliveredAt`;
- a way to know **unread** state. Today the log has no read flag. Either:
  - add `read_at` (nullable) + `POST /notifications/:id/read` and `POST /notifications/read-all`
    (per-caller pkh), or
  - expose a per-caller `lastSeenAt` and let the web compute unread client-side.
- The web maps `type` → a UI kind:
  `pull_success`/`fund_success`/`reactivate_success` → success;
  `paused`/`buffer_warning`/`auto_cancel_warning` → warning;
  `withdraw_success`/`created`/`canceled`/`stray_value_notice`/config → info.
  Please keep these type strings stable (the transition detector already emits
  `fund_success` / `withdraw_success` / `reactivate_success`).

The web polls (`GET /notifications`) on focus + a short interval; no websocket is required.

---

## 9. Confirmed-good endpoints the web will use as-is

- `POST /auth/challenge`, `POST /auth/session` (kept for compatibility; new tx-proof added).
- `GET /subscriptions` (`role`, `state`, `channel`, `plan` filters) ✅
- `GET /subscriptions/:stateCategory` (derived `status`, `n`, `m`, `arrears`,
  `payable`, `owedPreSettle`, `futurePeriods`, `history`) ✅
- `GET /subscriptions/:id/notifications` ✅
- `POST /subscriptions/:id/scheduled-cancel` / `DELETE …/scheduled-cancel` ✅
- `POST /subscriptions/:id/auto-cancel-policy` ✅
- `POST /subscriptions/discover` (creation hook) ✅
- `POST /offchain/subscriptions/:subscriptionId/link` (plan → sub link) ✅
- `GET /offchain/plan-data` (public plan feed) ✅
- `POST /offchain/channel`, `PUT /offchain/channel`, `GET /offchain/plans`,
  `POST /offchain/plans`, `PUT /offchain/plans/:id`, `DELETE /offchain/plans/:id` ✅
- Oracle `withdraw|reactivate|migrate/prepare|broadcast` and `oracle-migrate` ✅
- Mutual-consent relay routes ✅
- `GET /health` ✅

---

## 10. Web-side assumptions (so the txserver and web agree)

- **Network:** the web encodes cashaddr with `bchtest:` in dev and `bitcoincash:` in prod
  (`NEXT_PUBLIC_BCH_NETWORK`). The pkh is network-independent; only the display prefix differs.
  The web never shows a network indicator (per `PRODUCT.md`).
- **Auth identity:** the web derives `pkh = hash160(receive pubkey index 0)`. A subscription's
  `supporterPkh` / `supporteePkh` must match that derived pkh for it to appear on the dashboard.
- **0-conf:** the web treats every accepted tx as final; no pending/confirmation UI.
- **Escrow:** the web never shows strays as balance; `escrow` from the API is authoritative.
- **Creation:** the web builds the two-tx creation (`carrier P → creation C`) client-side and
  calls `POST /subscriptions/discover` after broadcast; `sourceOutputs`/`inputPaths` follow the
  same WizardConnect rules. If a `planId` is present, the web also calls the link route.

---

## 11. Suggested order for the txserver agent

1. CORS (§1) — unblocks all browser calls.
2. Wallet UTXO lookup (§3) — unblocks auth + funding.
3. Signed-challenge transaction auth (§2) — unblocks login.
4. Public channel read (§4) — unblocks channel/plan pages.
5. `sourceOutputs` on prepare (§5) + token routes in `develop` (§6).
6. Plan `unit` (§7) and notification read-state (§8).

---

## 12. SubscriptionView: include plan/channel context (P1)

The dashboard and detail currently render `"Oracle plan · 9f2a…"` because the
subscription view carries no plan title. The `subscription_link` row already
joins channel/plan; expose it on the view:

```jsonc
{
  "channelId": 2,
  "planId": 5,
  "planTitle": "Pro plan",
  "benefits": ["...", "..."]
}
```

`channelId`/`planId` also let the web match a subscription to the channel page and
the gated-content plan without a separate query. All optional (a scratch sub has
no link).

## 13. Pull history endpoint (P1)

`GET /subscriptions/:id` returns `history` = **notification** rows, not pulls. The
spec's "Payment history" needs the `pull` table:

```
GET /subscriptions/:id/pulls
→ [ { id, txid, periodsSettled, gross, fee, broadcastAt, status } ]
```

Until it exists the web derives pull entries from `pull_success` notifications
(approximate: no fee/periods breakdown).

## 14. Auto-cancel policy is channel-level (P1/P2)

The web UI presents auto-cancel as a **channel setting** (spec § Supportee policy),
but the API stores it per subscription (`subscription_id`). To wire the UI either:

- add `GET/PUT /offchain/channel/auto-cancel` (channel-level, applies to all the
  creator's subs), or
- return the effective policy per subscription and let the web aggregate.

The current per-sub `POST /subscriptions/:id/auto-cancel-policy` stays for
override/testing.

## 15. Expose `fundsCategory` on SubscriptionView (P1)

The web selects a matching token UTXO to fund/reactivate a token subscription and
must compare against the sub's funds category. `SubscriptionView` exposes
`assetType` but not `fundsCategory` (the row has it).

**Need:** add `fundsCategory` (hex) to `GET /subscriptions` and
`GET /subscriptions/:id`. Without it the web cannot select a token input and
shows "funds category not exposed (handoff §15)".

## 16. Oracle `fund` route (P1)

The token path has `fund-token/prepare|broadcast`; the oracle path has no `fund`.
The supporter top-up on a BCH sub needs:

```
POST /subscriptions/:id/fund/prepare
POST /subscriptions/:id/fund/broadcast
```

using the oracle contract's `fund` (no oracle message, state unchanged, absorbs
same-category BCH strays). Same `sourceOutputs` requirement as §5.

## 17. `setPkh` prepare/broadcast (P2)

The supporter's unilateral pkh transfer (`setPkh`) has no API route. The web shows
a "Transfer" action; it needs:

```
POST /subscriptions/:id/setpkh/prepare   { role: "supporter"|"supportee", newPkh }
POST /subscriptions/:id/setpkh/broadcast { signedHex }
```

The presence input is the party's own (client signs); no oracle message. Same
`sourceOutputs` requirement as §5.

## 18. Creation wizard data + broadcast (P0 for creation)

The web creation wizard is wired to the shared builder (`buildCarrier →
wallet sign → stateCategory → buildCreation → wallet sign → discover → link`).
It needs three data points the current plan/channel read does not expose:

1. **`fundsCategory`** on the plan (the token category of the plan's asset) —
   required to select the escrow input. Oracle plans additionally need the
   oracle pubkey/price at creation (not built yet).
2. **`supporteePkh`** — the channel's payout address as a 20-byte pkh. The
   channel stores `payoutAddress` (cashaddr); expose the pkh (or let the web
   decode it, which it already can).
3. **`servicePkh`** — the platform service pkh. Expose it via a public
   `GET /config` (or include it in channel/plan reads) so the wizard can build
   the commitment.

Also:
4. **Broadcast**: the wizard currently asks the wallet to broadcast each signed
   transaction (`broadcast: true`). A server-side `POST /wallet/broadcast { hex }`
   fallback would make creation work even when a wallet does not broadcast
   WizardConnect requests.
5. **`sourceOutputs`** for the two creation transactions are built client-side by
   the shared builder; no server change needed there.


