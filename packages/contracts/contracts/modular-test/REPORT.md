# Modularity spike — byte-size report

Spike artifact for `modular-test.md` §4 and `openspec/changes/modularity-spike/`.
Measures the **fast path**: the monolith (`token-subscription.cash`) vs the main
contract (`modular-test/token-main.cash` — the monolith minus the six rare
functions, keeping only `pull` and `fund`).

Both contracts are compiled **from source at test time** (`cashc.compileFile`), so
the numbers cannot drift from the `.cash` files. `pull`/`fund` txs are built with
the canonical harness layout (mode B, amount 10, period 86 400 s, escrow 101,
creation time 1 764 000 000) and serialized with `tx.build()`. The same test also
sends both txs through the VM (`send()`) and asserts they are **VM-accepted**, so
the measured txs are real, valid covenant spends — not just fee-checked.

Reproduce:

```bash
pnpm --filter contracts test -- modular-test/modularity
```

## §4 table — fast path (bytes)

Only `pull` and `fund` are measured. `modular-test.md` §4 scopes the fast path to
these two ("build `pull` first … stop"); the other six functions (`cancel`,
`modify`, `setPkh`, `withdraw`, `reactivate`, `migrate`) are **intentionally out
of scope** for this spike — they are the rare functions the full split would move
to aux contracts, and their size is not the go/no-go number.

| Function | Monolith tx B | Main tx B | Δ |
|---|---|---|---|
| `pull` | 4544 | 2292 | **2252** |
| `fund` | 4547 | 2295 | **2252** |

| Totals | Monolith | Main | Δ |
|---|---|---|---|
| redeem-script (bytecode) B | 1924 | 798 | **1126** |

**Reading the numbers.** The redeem script rides in the covenant inputs'
scriptSigs. A `pull`/`fund` tx has the same inputs and outputs under both
contracts, so the tx shrinks by exactly `2 × (redeem delta)` — there are two
covenant inputs (state + escrow), each carrying the redeem script. `2 × 1126 =
2252`, which is the measured `pull` and `fund` Δ exactly. No offsetting overhead.

> Note: the compiler's `artifact.bytecode` includes source maps and is **not** the
> on-chain size. The redeem-script column is `Contract.bytecode.length / 2` (the
> constructor-resolved script), which is what actually rides in the scriptSig.

## Go / no-go

**GO.** The sole deciding number is `pull`, and it shrinks by **2252 bytes
(≈ 49.6 %)** — from 4544 B to 2292 B. That is a large, meaningful hot-path win,
and the `pull`/`fund` saving is exactly the bytecode saving with no offsetting
overhead. Per `modular-test.md` §4, the fast path is worth pursuing.

## Trust seam / what the full split would add

This spike measures only the **fast path** (§4), not the §3.1 four-entry-point
target design. The full split (main + 3 auxs + factory) would re-add the rare
functions as aux contracts and introduce a **new trust seam** (design.md § Risks,
`modular-test.md` §6.7):

- **Main trusts the aux for the delta.** The aux receives `n`, `m`, `gross`,
  `owedPreSettle`, `carryOver` as off-chain-computed arguments and does **not**
  re-derive them; it checks only its own delta + auth. Main remains the only place
  that re-derives and validates the settle outputs and conservation.
- **The aux trusts main's off-chain settle args.** A bogus arg cannot produce a
  valid tx because main validates the settle outputs (0/1) and conservation, but
  the enforce chain must be airtight.

Other full-split costs (not counted here): total code goes up (duplicated
codec/`totalIn` across main + auxs + factory), and the aux UTXOs are an
economic/operational cost (dust, watcher subscriptions) — **not** a tx-size metric
(`modular-test.md` §3.8). P2S does not reduce per-tx size; it only shrinks the
resting aux UTXO (§4 P2S note). The only possible win is the hot path — and on
`pull` it is real.

## Addendum — the `fundSettle` combo (`modular-test.md` §3.1)

`modular-test.md` §3.1 proposes a single main function **`fundSettle`** that serves
both `pull` and `fund` (settle always runs — a no-op when `m = 0` — and the escrow
is recreated with everything in minus what settle paid). The fast-path spike above
shipped `pull` and `fund` as **two** functions. Which is smaller?

Measured (`test/modular-test/fundsettle.test.ts`, same parameters as above;
`token-fundsettle.cash` vs `token-main.cash` vs the monolith):

| Function | Monolith | Main (`pull`+`fund`) | `fundSettle` | Main → fundSettle |
|---|---|---|---|---|
| `pull` | 4544 | 2292 | **2080** | **−212** |
| `fund` | 4547 | 2295 | **2083** | **−212** |
| redeem script | 1924 | 798 | **693** | **−105** |

**The combo is smaller.** Merging the two functions **shrinks** both the pull and
the fund tx by ~212 bytes, and the redeem script by 105 bytes. The reason is
inlining: CashScript emits the shared scaffolding (`readState` unpacking,
`stateInputIndex`/`escrowInputIndex`/`totalIn` loops, the `writeState` call, the
`stateOk`/`fundsOk`/`tailOk` checks) **once per function**. Two functions ⇒ two
copies; one `fundSettle` ⇒ one copy. The merge deletes the duplicate copy — roughly
`2 × 105 ≈ 210` bytes of tx (the redeem script rides in the two covenant inputs),
which matches the measured −212 (the ±2 is ECDSA signature-length variance on the
fee-payer P2PKH input).

So on pure **size**, `fundSettle` wins: `pull` 2292 → 2080 B (~9 % smaller than the
already-good two-function main, ~54 % smaller than the monolith).

**The catch — it is not free over separate functions.** A single `fundSettle`
cannot enforce `pull`'s `gross > 0` gate ("balance does not cover a period") and
`fund`'s `gross = 0` path at the same time without an extra **mode argument** (or
branch on an argument). As written, the merged function treats a zero-payment pull
as a no-op top-up — it loses the guarantee that an underfunded subscription cannot
be "pulled" (nothing is paid, nothing advances, so no harm, but the explicit gate
is gone). The two-function main keeps `pull`'s gate for free. The full §3.1 design
resolves this by splitting on *whether settle runs* (`fundSettle` vs `noSettle`)
rather than by input shape.

**Takeaway:** if the goal is the smallest hot path, the `fundSettle` combo is
better (−212 B per pull/fund, −105 B script); the price is a mode argument (or a
weaker pull gate). The two-function fast path is the safer baseline.

## Addendum — the four-function main (mutual, `modular-test.md` §3.1)

The full §3.1 main has **four** entry points: `fundSettle` (settle, recreate
escrow), `noSettle` (no settle, recreate escrow), `migrateCancel` (settle, no
same-category escrow — path picked by output shape), and `create` (minimal carrier
presence). This is the **mutual** variant (it carries `create` + `factoryLock`);
the non-mutual v2 below drops those. Measured (`test/modular-test/fourfunc.test.ts`;
`token-fourfunc.cash`):

| Function | Monolith | Main (2 fn) | `fundSettle` (1 fn) | Four-fn main | 4 fn − 1 fn |
|---|---|---|---|---|---|
| `pull` | 4544 | 2292 | 2080 | **2846** | **+766** |
| `fund` | 4547 | 2295 | 2083 | **2849** | **+766** |
| redeem script | 1924 | 798 | 693 | **1075** | **+382** |

**Adding functions makes the hot path BIGGER.** In CashScript (P2SH) the **entire
contract bytecode is the redeem script** that rides in every spend's scriptSig —
the function selector picks a branch, it does not shrink the script. So every
function added to the main contract grows the redeem script, and therefore grows
**every** spend, including `pull` and `fund`. The four-function main is the
**largest** modular variant for the hot path: `pull` 2846 B, i.e. **+766 B over the
one-function `fundSettle`** and **+554 B over the two-function main** — though it
is still 1698 B (~37 %) smaller than the monolith.

This is exactly why `modular-test.md` §3.1 moves the rare functions **out** of main
into aux contracts: keeping them in main would tax every pull/fund. The four
functions belong in main only if the split is *not* taken; once aux contracts
exist, main should shrink back toward `fundSettle` alone.

### Full comparison (pull/fund tx bytes)

| Variant | `pull` | `fund` | redeem script |
|---|---|---|---|
| Monolith (all 8 functions) | 4544 | 4547 | 1924 |
| Two-function main (`pull` + `fund`) | 2292 | 2295 | 798 |
| One-function `fundSettle` | **2080** | **2083** | **693** |
| Four-function main (§3.1) | 2846 | 2849 | 1075 |

**Ranking for the hot path (smallest first):** `fundSettle` (1 fn) < two-function
main < four-function main < monolith. The one-function `fundSettle` is the smallest;
every extra function in the same contract costs the hot path.

## Addendum — factory + factory-aware main (mutual, `modular-test.md` §3.7)

> **Superseded — see the non-mutual addendum below.** This section documents the
> earlier **mutual** variant: a param-bearing factory (`factory.cash` /
> `factory-param.cash`) plus a main that carries `factoryLock` and a `create`
> function. §3.7 later **dropped mutual**; the shipped design is the non-mutual
> main v2 + `factory-v2.cash` (and `factory-v3.cash`, which also creates the auxs).

The creation covenant (factory) here is **param-bearing** (it takes the commitment,
so its address is `f(commitment)`), and locks the carrier `P`'s output 0. To make
`create` cheap, main takes the factory lock as a **second constructor param** and
checks the carrier at a **fixed input 0**:

```
main(stateCategory, factoryLock)      // factoryLock = hash160(factory(commitment))
create: require(input[0].outpointTransactionHash == stateCategory)
        require(input[0].outpointIndex == 0)
        require(input[0].lockingBytecode == P2SH20(factoryLock))
```

The factory embeds main's template and recomputes the sub address at runtime —
**no circularity**: it reads `stateCategory` from its own input
(`outpointTransactionHash`), computes `factoryLock = hash160(this.activeBytecode)`,
and rebuilds `mainLock = P2SH32(hash256(push20(factoryLock) ‖ push32(stateCategory)
‖ MAIN_TEMPLATE))`. One-directional: **main embeds nothing**; the factory embeds
main (the accepted sync hazard, `modular-test.md` §3.7).

Measured (`test/modular-test/factory.test.ts`; `token-main-factory.cash` +
`factory.cash`):

| Function | Monolith | Main + factory (4 fn, 2 params) | Δ |
|---|---|---|---|
| `pull` | 4544 | **2868** | −1676 |
| `fund` | 4547 | **2871** | −1676 |
| redeem script | 1924 | **1086** | −838 |

The factory-aware main is the four-function main (1075 B script) plus the
`factoryLock` constructor push (a 20-byte push rides in the redeem script), so
`pull`/`fund` are **2868/2871 B** — 22 B more than the four-function main (2846),
still 1676 B (~37 %) below the monolith.

**The factory itself is not on the hot path.** Its redeem script (1227 B) rides
only in the **creation** tx — the one spend of the carrier `(P, 0)`. `pull`/`fund`
never touch it. The factory's cost is per-creation, not per-pull.

**`create` is cheap because the carrier is at a fixed index.** With the carrier
pinned to input 0 (and main taking `factoryLock` as a param), `create` is three
direct index checks — no scan over `tx.inputs`. Main still embeds no factory
template, so the hot path pays only the 20-byte `factoryLock` push.

### Full comparison (pull/fund tx bytes)

| Variant | `pull` | `fund` | redeem script |
|---|---|---|---|
| Monolith (all 8 functions) | 4544 | 4547 | 1924 |
| Four-function main (§3.1) | 2846 | 2849 | 1075 |
| **Factory-aware main (4 fn + `factoryLock`)** | **2868** | **2871** | **1086** |
| Two-function main (`pull` + `fund`) | 2292 | 2295 | 798 |
| One-function `fundSettle` | **2080** | **2083** | **693** |

The factory adds ~22 B to the hot path (the `factoryLock` push) on top of the
four-function main; the factory script itself is creation-only.

### Variant — commitment as a constructor param (`factory-param.cash`)

The commitment can equally be a **constructor param** (`Factory(bytes commitment)`)
instead of an unlock arg. It still works, and there is still no circularity:

- the commitment does **not** contain `stateCategory` (that is main's separate
  constructor param), so the carrier `P` can be locked to `Factory(commitment)`
  **before `P.txid` is known**;
- the factory reads `stateCategory` from its own input at spend time
  (`outpointTransactionHash`), then computes `mainLock` exactly as before.

The only difference: `factoryLock = hash160(this.activeBytecode)` now includes the
commitment push, so the **factory address is per-commitment** (`f(commitment)`)
rather than a single fixed address. That is still knowable in advance (the
commitment is known before the carrier), so the creation flow is unaffected. The
factory script size is the same (~1227 B); main and the hot path are unchanged.

Verified by `test/modular-test/factory-param.test.ts` (4 tests): constructor shape,
`mainLock` in sync, per-commitment address, and a real VM-accepted creation that
rejects an underfunded escrow and a minting NFT.

> **Ordering note (both variants).** The factory reads `stateCategory` from
> `outpointTransactionHash`, which the VM **reverses**, and feeds those bytes into
> `mainHash`. So main's `stateCategory` constructor arg must be in that same
> (display) order for the factory to reproduce the address. A wiring detail for the
> full split, not a measurement issue.

### Ordering reconciliation (verified)

`test/modular-test/factory-reconcile.test.ts` proves the convention end-to-end:
a sub created through the factory has **exactly** the same address as the
harness's main instance, and the harness can drive a `pull` on it.

The convention, both sides:

| Value | Order |
|---|---|
| carrier txid `P` (provider registration) | provider byte order |
| `stateCategory` = VM `outpointTransactionHash` | **reverse(P)** |
| main's `stateCategory` constructor arg | **reverse(P)** (must match the factory) |
| state-NFT category (provider registration) | `P` (the VM reverses it back to `reverse(P)` for `tokenCategory`) |

So `main(stateCategory = reverse(P), factoryLock)` and the factory agree, and the
state output locked to that address is exactly what the harness builds. The test
asserts `sub.contract.lockingBytecode === main.lockingBytecode` and then runs a
VM-accepted `pull` (via `fundSettle`) that advances the clock by one period and
leaves the seed — i.e. the reconciled sub is fully spendable, not just addressable.

## Addendum — non-mutual main v2 + factory v2 (`modular-test.md` §3.7)

`modular-test.md` §3.7 **drops the mutual scheme**: there is no `main.create`, no
ticket UTXO, and no `factoryLock` param on main. Main is the plain
`TokenSubscription(stateCategory)` (one param); the factory is a separate,
param-bearing covenant that runs once per sub. The canonical-path proof is the
**carrier lock** (independently observable on-chain), not a main↔factory "present"
check — and mutual was exactly as bypassable as the plain factory, so it bought no
stronger guarantee.

Measured (`test/modular-test/main-v2.test.ts`; `token-main-v2.cash` +
`factory-v2.cash`):

| Function | Monolith | Four-fn main (mutual) | **Main v2 (non-mutual)** | Δ vs monolith |
|---|---|---|---|---|
| `pull` | 4544 | 2846 | **2766** | **−1778** |
| redeem script | 1924 | 1075 | **1035** | **−889** |

Dropping the mutual machinery shrinks `pull` by another **80 B** (2846 → 2766) and
the script by 40 B (1075 → 1035): main no longer carries the `factoryLock` param,
the `create` function, or the factory-present check.

### Creation tx — with vs without the factory

| Creation path | tx B |
|---|---|
| **With factory** (carrier locked to `factory-v2`, factory runs) | **1963** |
| **Without factory** (bypass: carrier locked to the supporter, self-mint) | **746** |
| Factory overhead | **+1217** |

The `+1217` is the factory's redeem script (~1189 B) riding in the carrier input's
scriptSig. The factory is **creation-only** — it never appears in `pull`/`fund`.

> **The bypass is real and cheap.** The "without factory" path (746 B) is the
> honest limit: the factory is **not consensus-mandatory**. To mint the state NFT
> you must spend `(P, 0)`, and the creator chooses what `(P, 0)` is locked to. A
> creator who locks it to their own script self-mints and skips the factory. The
> canonical-path proof is therefore a **historical check** — fetch `P`, inspect
> output 0's lock — and the txserver genesis validation covers all paths off-chain.

### Full hot-path ranking (pull bytes)

| Variant | `pull` | redeem script |
|---|---|---|
| Monolith (8 fn) | 4544 | 1924 |
| Factory-aware main (mutual, 4 fn + `factoryLock`) | 2868 | 1086 |
| Four-function main (mutual) | 2846 | 1075 |
| **Non-mutual main v2 (3 fn)** | **2766** | **1035** |
| Two-function main (`pull` + `fund`) | 2292 | 798 |
| One-function `fundSettle` | **2080** | **693** |

## Addendum — mutual factory vs factory v2

Both factories take the commitment as a constructor param, so the comparison is
apples-to-apples. Measured (`test/modular-test/factory-mutual-vs-v2.test.ts`):

| tx | Mutual | v2 | Δ (v2 − mutual) |
|---|---|---|---|
| creation | 2000 | **1963** | **−37** |
| `pull` | 2868 | **2766** | **−102** |
| factory script | 1349 | **1312** | −37 |
| main script | 1086 | **1035** | −51 |

The non-mutual v2 wins on both: the creation tx is 37 B smaller (the factory no
longer computes `factoryLock` and the mutual main is smaller), and `pull` is 102 B
smaller (no `factoryLock` param, no `create`, no factory-present check). This is
the §3.7 result: dropping mutual is strictly better, with the same (non-)guarantee.

## Addendum — aux contracts (`modular-test.md` §3.2)

Three **param-free** aux contracts (fixed addresses; the aux id rides in the NFT
commitment). Measured (`test/modular-test/aux.test.ts`):

| Aux | Functions | redeem script B |
|---|---|---|
| `settle-aux.cash` | `withdraw`, `cancel` (minimal) | **236** |
| `no-settle-aux.cash` | `modify`, `setPkh`, `reactivate`, `scheduleCancel`, `unscheduleCancel`, `cancel` (minimal) | **321** |
| `migrateCancel-aux.cash` | `migrate`, `cancel` | **218** |
| **total aux** | | **775** |

Each aux: reads its own `stateCategory` from its input's `tokenCategory`, requires
a **main input present** (the mutable state NFT, `stateCategory + 0x01`), validates
its own delta + auth, and trusts main for the class invariant + the settle outputs
(`modular-test.md` §2). The two non-migrate auxs carry a **minimal `cancel`** that
requires the migrateCancel-aux present (so they can be burned at cancel); the
migrateCancel-aux's `cancel` requires **all three** auxs present (forcing the other
two in and burned), while its `migrate` requires it is the **only** aux present.

The aux scripts are **not** on the hot path: `pull`/`fund` carry only the main
redeem script. The aux bytes ride only in governance txs (the aux input's
scriptSig). Total aux code (775 B) is the full-split cost, per `modular-test.md`
§6.6.

### Complete measurement table (all variants)

| Variant | `pull` tx B | `fund` tx B | redeem script B |
|---|---|---|---|
| Monolith (8 fn) | 4544 | 4547 | 1924 |
| Two-function main (`pull` + `fund`) | 2292 | 2295 | 798 |
| One-function `fundSettle` | 2080 | 2083 | 693 |
| Four-function main (mutual, §3.1) | 2846 | 2849 | 1075 |
| Factory-aware main (mutual) | 2868 | 2871 | 1086 |
| **Non-mutual main v2 (3 fn)** | **2766** | — | **1035** |
| settle-aux | — | — | 236 |
| no-settle-aux | — | — | 321 |
| migrateCancel-aux | — | — | 218 |

| Creation tx | B |
|---|---|
| With factory (mutual) | 2000 |
| With factory (v2) | 1963 |
| Without factory (bypass) | 746 |

**Go/no-go (unchanged): GO.** The hot path shrinks by 49–54 % depending on the
main variant; the smallest is the one-function `fundSettle` (2080 B), and the
non-mutual main v2 (2766 B) is the smallest variant that keeps the full §3.1 entry
point set without the dropped mutual machinery.

## Addendum — rare functions, monolith vs modular (`modular-test.md` §4)

The six rare functions, each built as a **monolith** tx (canonical harness layout)
and as a **modular** tx (`token-main-v3.cash` + the relevant aux), both
VM-accepted, then serialized (`test/modular-test/rare-functions.test.ts`):

| Function | Monolith B | Modular B | Δ (modular − monolith) |
|---|---|---|---|
| `modify` | 4559 | 3826 | **−733** |
| `setPkh` | 4532 | 3664 | **−868** |
| `withdraw` | 4613 | 3431 | **−1182** |
| `reactivate` | 4616 | 3907 | **−709** |
| `migrate` | 4824 | 3864 | **−960** |
| `cancel` | 4334 | 4043 | **−291** |

Redeem scripts: `main-v3` **1130 B**; aux `settle-aux` 220 B, `no-settle-aux`
347 B, `migrateCancel-aux` 218 B (total aux **785 B**).

**Every rare function is smaller modular than in the monolith** — even though the
modular tx carries an extra aux input (and, for `cancel`, three). The reason is the
same whole-script-in-scriptSig effect: the monolith's ~1924 B redeem script rides
in **both** covenant inputs, while the modular tx carries main-v3 (~1130 B) in the
two covenant inputs plus a small aux script (~220–347 B) in the aux input. The
modular rare tx is smaller by roughly `2 × (1924 − 1130) − aux ≈ 1588 − aux`.

**The modular mapping** (main entry point + aux):

| Function | Main | Aux | Aux-count rule |
|---|---|---|---|
| `modify` | `noSettle` | no-settle-aux | exactly 1 |
| `setPkh` | `noSettle` | no-settle-aux | exactly 1 |
| `reactivate` | `noSettle` | no-settle-aux | exactly 1 |
| `withdraw` | `fundSettle` | settle-aux | ≤ 1 |
| `migrate` | `migrateCancel` | migrateCancel-aux | only itself (aux-enforced) |
| `cancel` | `migrateCancel` | all 3 auxs (burned) | all 3 (aux-enforced) |

`fundSettle` allows **up to one** aux (settle-aux, for `withdraw`); none for
pull/fund. `noSettle` requires **exactly one** aux. `migrateCancel` imposes **no
main-side aux rule** — the aux enforces it (`migrate` requires it is the only aux;
`cancel` requires all three).

**Factory creates the auxs.** `factory-v3.cash` requires the 3 aux NFTs
(category `stateCategory`, immutable, commitments `0x01`/`0x02`/`0x03`) as creation
outputs, per `modular-test.md` §3.8 ("created at sub genesis"). A creation without
them is rejected (`factory: expected exactly one settle-aux NFT`).

**Trust seam (unchanged, now exercised).** Main validates the class invariant +
conservation; the aux validates its own delta + auth and trusts main's
off-chain-supplied values (`escrowOut`, payout index, etc.). Main's `tailOk` passes
immutable aux NFTs (`stateCategory`, 1-byte commitment) through, rejecting only the
state NFT (`+0x01`) and minting (`+0x02`) — a *downgraded* state NFT carries the
121-byte commitment, so the 1-byte-commitment check rejects it. Main cannot know
the aux addresses (that would bloat every spend), so it trusts the aux scripts to
validate themselves — the documented seam (`modular-test.md` §6.7).
