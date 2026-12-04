# Code Review: Modularity Spike — final (all variants + aux + factory)

**Date**: 2026-12-02
**Reviewer**: OpenCode Reviewer Agent
**Scope**: `modular-test.md`; `openspec/changes/archive/2026-12-01-modularity-spike/`
(proposal, design, tasks, spec); `openspec/specs/contract-modularity/spec.md`;
`packages/contracts/contracts/modular-test/` (12 files: `REPORT.md` + 11 `.cash`);
`packages/contracts/test/modular-test/` (9 suites + `harness.ts`); comparison against
`packages/contracts/contracts/token-subscription.cash`.
**Mode**: Full report. Read-only on code/tests/spec. I restored two
`artifacts/*.artifact.ts` timestamp-only churn files created by running
`pnpm --filter contracts compile` (Finding 3); that is the only write outside this report.

**Verdict**: **approve-with-comments** — no correctness, security, or spec-compliance defect.
The measurement is reproduced exactly; the variants' claims are all true; isolation holds. The
comments are documentation accuracy (two stale/incorrect statements in `REPORT.md`), an
unrelated untracked `experiments/` dir, and test-completeness gaps in the aux set.

---

## Summary

This is a **spike** that outgrew its original fast-path brief. It now contains:

- the fast-path main (`token-main.cash`, `pull`+`fund`), the `fundSettle` combo
  (`token-fundsettle.cash`), the four-function main (`token-fourfunc.cash`), the mutual
  factory-aware main (`token-main-factory.cash`) and the non-mutual main v2
  (`token-main-v2.cash`);
- two factories (`factory.cash` param-free, `factory-param.cash` / `factory-v2.cash`
  commitment-as-param);
- three param-free aux contracts (`settle-aux`, `no-settle-aux`, `migrateCancel-aux`);
- nine Jest suites and a copied, artifact-injectable `harness.ts`;
- `REPORT.md`, the primary deliverable.

I re-ran the whole scratch suite and **every number in `REPORT.md` reproduces exactly**:

| Suite | Tests | Result |
|---|---|---|
| `modularity.test.ts` | 8 | PASS (399 s) |
| `fundsettle.test.ts` + `fourfunc.test.ts` + `main-v2.test.ts` + `factory-mutual-vs-v2.test.ts` + `aux.test.ts` | 16 | PASS (385 s) |
| `factory.test.ts` + `factory-param.test.ts` + `factory-reconcile.test.ts` | 9 | PASS (85 s) |

Reproduced console output (verbatim):

```
pull 4544 | main 2292 | Δ 2252 ;  fund 4547 | 2295 | 2252 ;  redeem 1924 | 798 | 1126
fundSettle: pull 2080 / fund 2083 / script 693   (main 2292/2295/798)
four-func:  pull 2846 | fund 2849 | script 1075  (4fn − 1fn = +766 / +382)
factory-aware main: pull 2868 | fund 2871 | script 1086
main v2: pull 2766 | script 1035 ; creation with factory 1963 | without 746 | overhead 1217
mutual vs v2: creation 2000 vs 1963 (−37) ; pull 2868 vs 2766 (−102) ; factory 1349 vs 1312 ; main 1086 vs 1035
aux: settle-aux 236 | no-settle-aux 321 | migrateCancel-aux 218
```

The go/no-go is **GO** and is decided solely by `pull` (2252 B, ≈ 49.6 %), as the spec requires.

---

## Findings

### Critical
None.

### Important

1. **`REPORT.md` §"factory + factory-aware main" describes the *mutual* design with a
   *param-free* factory — a self-contradiction** (`contracts/modular-test/REPORT.md:160-235`,
   esp. `:162-178`).
   - **What this is:** the section says "The creation covenant (factory) is **param-free**"
     (`:162`) and then describes "main takes the factory lock as a **second** constructor param"
     with `factoryLock = hash160(factory(commitment))` (`:167-170`) — i.e. a **param-bearing**
     factory. It then says the factory "reads `stateCategory` from its own input … computes
     `factoryLock = hash160(this.activeBytecode)`" (`:174-176`), which is the **param-free**
     behavior.
   - **Problem:** the two descriptions cannot both be true. The code shows there are two
     distinct variants: `factory.cash` is param-free and computes
     `factoryLock = hash160(this.activeBytecode)` (`factory.cash:34`), while
     `factory-param.cash` / `factory-v2.cash` take `bytes commitment` as a constructor param and
     compute `factoryLock = hash160(this.activeBytecode)` **including the commitment push**
     (`factory-v2.cash:28-35`). The section conflates them.
   - **Why it does not change the result:** the *measurements* in the section (pull 2868/2871,
     script 1086) are correct and reproduced; only the prose is wrong. The later
     "Variant — commitment as a constructor param" subsection (`:216-231`) and the "non-mutual
     main v2" section (`:264-330`) are accurate.
   - **Fix:** reword `:162-178` to say the section covers the **mutual** scheme with the
     **commitment-as-param** factory (`factory-param.cash`), and move/point the param-free
     description to a clearly-labelled variant. One paragraph.

2. **`REPORT.md` "Addendum — the four-function main" calls `create` a fourth *main* entry
   point — but the §3.1 four-function main is mutual, and §3.7 dropped `create` from main**
   (`contracts/modular-test/REPORT.md:120-125`).
   - **What this is:** the addendum lists the four entry points as "`fundSettle` … `noSettle` …
     `migrateCancel` … and `create` (minimal carrier presence)".
   - **Problem:** `modular-test.md` §3.1 defines the four-function main as
     `fundSettle`/`noSettle`/`migrateCancel`/`create` **in the mutual scheme**; §3.7 explicitly
     **drops** `create` from main (main becomes three functions). Both variants exist in the
     scratch dir (`token-fourfunc.cash` has `create`; `token-main-v2.cash` does not), so the
     report is not *false* — but it does not state that the four-function main is the **mutual**
     variant, so a reader cannot tell which §3.1/§3.7 branch each table row belongs to.
   - **Fix:** label the four-function and factory-aware rows "mutual (§3.1)" and the v2 row
     "non-mutual (§3.7)". The v2 section already does this; the earlier sections should too.

### Minor

3. **`pnpm --filter contracts compile` rewrites the two tracked artifacts' `updatedAt`**
   (`packages/contracts/artifacts/*.artifact.ts`).
   - Pre-existing repo behaviour, **not** caused by the spike (same as the 2026-12-01 review,
     Finding 3). But it means "no tracked file outside the two scratch dirs changed" is only
     true if the reviewer restores the churn. I restored both files; `git status` is now clean of
     them. The archive commit must exclude this timestamp churn.

4. **Untracked `packages/contracts/experiments/create-check/` (13 `.mjs` files) is not part of
   the spike's declared scope** (`modular-test.md` §7 names only the two scratch dirs).
   - **Determination:** it is **unrelated** to the spike deliverable — it is never committed
     (`git log -- packages/contracts/experiments` is empty), it is not referenced by any test or
     by `REPORT.md`, and its files (`activebytecode*.mjs`, `ordering.mjs`, `template-param*.mjs`,
     `variants.mjs`, …) are ad-hoc probes of the same factory/`activeBytecode` questions. It is
     almost certainly the spike author's scratch probes, but since it is untracked and outside
     the declared scratch dirs, it should be **deleted or explicitly ignored** before archiving
     so it does not leak into the archive commit. It does **not** affect the measurement or
     isolation of tracked files.

### Nice to have

5. **`harness.ts` is a full copy, not a shared import** (`test/modular-test/harness.ts`, 748
   lines vs the 722-line original; the diff is ~26 lines: injectable `artifact`, `stateCategory`,
   `constructorArgs`, renamed import, doc comment). This is the **prescribed** approach
   (`modular-test.md` §7 "copy it, do not edit the original"), so it is not a defect — flagged
   only so a future reader knows why the two diverge. The original
   `test/helpers/harness.ts` is **not** edited (verified).

6. **`REPORT.md` does not carry a "spike only / not a production contract" banner.**
   Every `.cash` file carries one (e.g. `token-main.cash:6`), but `REPORT.md` — the file most
   likely to be read in isolation — does not. One line at the top would prevent the numbers
   being mistaken for a production commitment.

---

## Spec Compliance

Spec: `openspec/specs/contract-modularity/spec.md` (living) and
`openspec/changes/archive/2026-12-01-modularity-spike/specs/contract-modularity/spec.md`.

### Requirement: Fast-path main contract

| Scenario | Evidence | Status |
|---|---|---|
| Main exposes only the fast path | `modularity.test.ts:78-83`; `main.abi` = `['fund','pull']`; monolith keeps all six | Compliant |
| Main keeps the monolith's constructor and commitment layout | `modularity.test.ts:85-91`; `constructorInputs` equal; `commitmentSize() == 121` | Compliant |
| Main is smaller than the monolith | `modularity.test.ts:93-95`; 798 B < 1924 B | Compliant |

### Requirement: Fast-path behaviour is preserved

| Scenario | Evidence | Status |
|---|---|---|
| Pull succeeds and recreates the covenant | `modularity.test.ts:97-104` (`send()` green) | Compliant |
| Fund succeeds and absorbs the top-up | `modularity.test.ts:97-104` | Compliant |
| Omitting the escrow is rejected | `modularity.test.ts:106-117`; both assert `/escrow: missing co-created escrow input/` | Compliant |

### Requirement: Byte-size measurement

| Scenario | Evidence | Status |
|---|---|---|
| Pull tx size reported for both contracts | `modularity.test.ts:119-126,128-150`; 4544 vs 2292 | Compliant |
| Fund tx size reported for both contracts | `modularity.test.ts:128-150`; 4547 vs 2295 | Compliant |
| The pull saving tracks the bytecode delta | `modularity.test.ts:119-126`; asserts `monoPull − mainPull === 2 × (monoBytecode − mainBytecode)` | Compliant |

### Requirement: Go/no-go on the hot path

| Scenario | Evidence | Status |
|---|---|---|
| Recommendation follows the pull delta | `REPORT.md:48-53` — GO, decided solely by `pull` (2252 B, ≈ 49.6 %) | Compliant |

### Requirement: Isolation

| Scenario | Evidence | Status |
|---|---|---|
| Normal build ignores the scratch contracts | `pnpm --filter contracts compile` emits only `oracle-subscription` + `token-subscription`; no scratch artifact | Compliant |
| Existing tests are untouched | `git status --porcelain --untracked-files=no` is **empty** (after restoring compile churn); no tracked file outside the two scratch dirs changed | Compliant |

**Spec Compliance: 12/12 scenarios (100 %).**

### `modular-test.md` §3 / §4 / §5 / §7 (design intent)

| Brief requirement | Status | Note |
|---|---|---|
| §3.1 four-function main (`fundSettle`/`noSettle`/`migrateCancel`/`create`) | Implemented | `token-fourfunc.cash` (mutual) + `token-main-v2.cash` (non-mutual, 3 fn) |
| §3.2 three param-free aux + factory | Implemented | `settle-aux`/`no-settle-aux`/`migrateCancel-aux` param-free; `factory.cash` param-free; `factory-param`/`factory-v2` param-bearing |
| §3.5 cancel: 3 auxs, migrateCancel-aux owns cancel, minimal cancel in the other two | Implemented | `migrateCancel-aux.cash:56-67` (`auxCount == 3`); `settle-aux.cash:71-77`, `no-settle-aux.cash:98-104` (minimal cancel) |
| §3.7 factory non-mutual; no `main.create`; carrier-lock proof | Implemented | `factory-v2.cash` + `token-main-v2.cash` (no `create`); `factory.cash`/`token-main-factory.cash` are the **superseded mutual** variant, kept for comparison |
| §3.7 assertion test: `factory-computed mainLock == main instance lockingBytecode` | Implemented | `factory.test.ts:64-76`, `factory-param.test.ts:63-90`, `main-v2.test.ts:81-98`, `factory-reconcile.test.ts:58-135` |
| §4 measurement: compile from source, tx size + redeem bytes, `2×` delta | Implemented | `modularity.test.ts` (all from `compileFile`) |
| §5 invariants for kept functions | Preserved | `pull`/`fund` byte-identical to the monolith (diffed); escrow-omission tests green |
| §7 isolation | Holds (tracked files) | see Finding 4 for the untracked `experiments/` dir |

**Intentional divergences (not defects):**
- **§3.7 mutual dropped.** The user dropped the mutual factory. The spike *kept* the mutual
  variant (`token-fourfunc.cash`, `token-main-factory.cash`, `factory.cash`, `factory-param.cash`)
  **as a comparison baseline**, then built the non-mutual v2. This is a superset of the brief,
  not a contradiction — but the report must label which rows are mutual (Finding 2).
- **Aux contracts are simplified.** They check only their own delta + auth, require a main input
  present, and enforce the aux-count rule; they do **not** re-derive settle values (by design,
  §2). This matches the brief.

---

## Measurement soundness

- **Compiled from source** — `compileFile` on every `.cash` path at test time
  (`modularity.test.ts:27,65-66`; same pattern in all suites). Numbers cannot drift. ✅
- **Redeem-script size** — `Contract.bytecode.length / 2` (`modularity.test.ts:37`), the
  constructor-resolved on-chain script, **not** `artifact.bytecode` (which carries source maps).
  `REPORT.md:44-46` documents this explicitly and correctly. ✅
- **`2 × bytecode delta`** — correct: a `pull`/`fund` tx has two covenant inputs (state +
  escrow), each carrying the redeem script; inputs/outputs otherwise equal. `2 × 1126 = 2252`
  matches the measured Δ **exactly** (`modularity.test.ts:119-126`). ✅
- **VM-accepted** — every variant asserts a real `send()` (VM) before/alongside measuring:
  `modularity.test.ts:97-104`, `fundsettle.test.ts:82-101`, `fourfunc.test.ts:94-113`,
  `main-v2.test.ts:150`, `factory.test.ts:156`, `factory-param.test.ts:161`,
  `factory-reconcile.test.ts:107,131`, `aux.test.ts:106`. ✅
  - Note: `txBytes` itself uses `tx.build()` (`modularity.test.ts:40`), which applies
    fee/implicit-burn checks only; VM acceptance is asserted separately by `send()`. The
    2026-12-01 review flagged the `REPORT.md:11-12` wording for this; the current `REPORT.md`
    still says "sends both txs through the VM (`send()`) and asserts they are **VM-accepted**",
    which is **accurate** for the suite as a whole. No action.
- **Go/no-go decided solely by `pull`** — `REPORT.md:48-53`. ✅
- **Numbers reproduced** — all tables in `REPORT.md` match the re-run console output exactly
  (see Summary). ✅

---

## Correctness of the variants

| Variant | Claim in `REPORT.md` | Verified? | Evidence |
|---|---|---|---|
| `fundSettle` combo < two-function main | pull 2080 < 2292; script 693 < 798 (−212 / −105) | ✅ | `fundsettle.test.ts:103-129`; reproduced |
| Four-function main > one-function | pull 2846 > 2080; script 1075 > 693 (+766 / +382) | ✅ | `fourfunc.test.ts:115-139`; reproduced |
| Non-mutual main v2 < mutual | pull 2766 < 2846 (−80); script 1035 < 1075 (−40) | ✅ | `main-v2.test.ts:157-179`; reproduced |
| Mutual vs v2 (apples-to-apples) | creation −37, pull −102, factory −37, main −51 | ✅ | `factory-mutual-vs-v2.test.ts:117-141`; reproduced |
| Factory computes mainLock from embedded template (sync + ordering) | address equality | ✅ | `factory.test.ts:64-76`, `factory-param.test.ts:63-90`, `main-v2.test.ts:81-98` |
| Reconcile test proves address equality + spendable pull | factory-created sub == harness main; pull advances clock, seed survives | ✅ | `factory-reconcile.test.ts:58-135` |
| Factory-aware main adds ~22 B over four-fn | pull 2868 vs 2846 | ✅ | `factory.test.ts:167-204`; reproduced |
| Bypass is real and cheap | without factory 746 vs with 1963 | ✅ | `main-v2.test.ts:181-234`; reproduced |
| Aux: param-free, main-present, aux-count (migrate=1, cancel=3), minimal cancel | see below | ⚠️ partial | `aux.test.ts:32-107` |

**Aux contracts — code inspection:**
- **Param-free:** all three have `constructorInputs == []` (`aux.test.ts:33,35,44`); verified by
  `settle-aux.cash:49`, `no-settle-aux.cash:56`, `migrateCancel-aux.cash:45`. ✅
- **Main-present check:** each aux requires `tokenCategory == stateCategory + 0x01`
  (`settle-aux.cash:28-35`, `no-settle-aux.cash:24-31`, `migrateCancel-aux.cash:25-32`). ✅
- **Aux-count rules:** `migrate` requires `auxCount == 1` (`migrateCancel-aux.cash:52`);
  `cancel` requires `auxCount == 3` (`:63`). ✅
- **Minimal cancel:** `settle-aux.cancel` / `no-settle-aux.cancel` require the migrateCancel-aux
  present by category + id `0x03` and burn the aux (`settle-aux.cash:71-77`,
  `no-settle-aux.cash:98-104`). ✅
- **⚠️ Test coverage gap:** `aux.test.ts` only VM-exercises the **minimal cancel** path
  (`aux.test.ts:59-107`). It does **not** VM-exercise `withdraw`, `modify`, `setPkh`,
  `reactivate`, `scheduleCancel`, `unscheduleCancel`, `migrate`, or `migrateCancel.cancel`.
  The ABI-shape and size assertions (`aux.test.ts:32-57`) are real, but the behavioral claims in
  `REPORT.md:344-350` ("validates its own delta + auth", "migrate requires it is the only aux",
  "cancel requires all three") are **not backed by a VM test**. See Test Coverage.

---

## Test Coverage

Scratch suite = 9 files, 33 tests, all green.

| Contract / variant | Test | Status |
|---|---|---|
| `token-main.cash` (2 fn) | `modularity.test.ts` | ✅ covered (ABI, layout, size, VM pull/fund, escrow rejection, `2×` delta) |
| `token-fundsettle.cash` (1 fn) | `fundsettle.test.ts` | ✅ covered (ABI, VM pull+fund, sizes) |
| `token-fourfunc.cash` (4 fn) | `fourfunc.test.ts` | ✅ covered (ABI, VM pull/fund via `fundSettle`, sizes) |
| `token-main-factory.cash` + `factory.cash` | `factory.test.ts` | ✅ covered (ABI, sync, VM creation, bad-creation rejection, sizes) |
| `factory-param.cash` | `factory-param.test.ts` | ✅ covered (ABI, sync, per-commitment address, VM creation, rejections) |
| `factory-param.cash` + `token-main-factory.cash` (ordering) | `factory-reconcile.test.ts` | ✅ covered (address equality + VM pull) |
| `token-main-v2.cash` + `factory-v2.cash` | `main-v2.test.ts` | ✅ covered (ABI, sync, VM creation, rejections, sizes, bypass) |
| `token-main-factory.cash` + `factory-param.cash` vs v2 | `factory-mutual-vs-v2.test.ts` | ✅ covered (creation + pull comparison) |
| `settle-aux.cash` | `aux.test.ts` | ⚠️ **partial** — ABI + size + minimal `cancel` VM; `withdraw` **MISSING** |
| `no-settle-aux.cash` | `aux.test.ts` | ⚠️ **partial** — ABI + size + minimal `cancel` VM; `modify`/`setPkh`/`reactivate`/`scheduleCancel`/`unscheduleCancel` **MISSING** |
| `migrateCancel-aux.cash` | `aux.test.ts` | ⚠️ **partial** — ABI + size + `cancel` VM (via the cancel tx); `migrate` **MISSING** |

**Gaps (all in the aux set):**
1. No VM test for `settle-aux.withdraw`, `no-settle-aux.{modify,setPkh,reactivate,scheduleCancel,unscheduleCancel}`,
   `migrateCancel-aux.migrate`, or `migrateCancel-aux.cancel` as a *standalone* path.
2. No negative test that the aux-count rules actually **reject** (e.g. `migrate` with a second
   aux present, `cancel` with only two auxs). The `require(auxCount == …)` lines are inspected
   but not exercised.
3. No test that the minimal `cancel` **cannot** be reached outside a real cancel (the
   reachability argument in `modular-test.md` §3.2 / §6.5). The `aux.test.ts` cancel tx is the
   *positive* case only.

These gaps do **not** affect the go/no-go (decided by `pull`, which is fully covered) and do not
invalidate the aux *size* numbers. They do mean the aux *behavioral* claims are asserted by
inspection, not by the VM.

---

## Isolation (`modular-test.md` §7)

`git status --porcelain --untracked-files=no` → **empty** (after restoring compile churn).

- No **tracked** file outside `contracts/modular-test/` and `test/modular-test/` is modified. ✅
- Real contracts (`token-subscription.cash`, `oracle-subscription.cash`), existing tests,
  txserver, `packages/shared`, web app — untouched. ✅
- `pnpm --filter contracts compile` emits **no** scratch artifact (only the two real contracts,
  reproduced). ✅
- `test/helpers/harness.ts` **not** edited (spike uses its own copy). ✅
- **Untracked `packages/contracts/experiments/create-check/`** — unrelated to the spike
  deliverable (never committed, not referenced); delete or ignore before archiving (Finding 4).
- **`modular-test.md` itself is untracked** — it is the spike brief and should be committed with
  the archive (or explicitly ignored).

---

## Documentation

- `REPORT.md` numbers match the reproduced run **exactly**. ✅
- Go/no-go stated and tied to `pull`. ✅
- Trust-seam note present and accurate (`REPORT.md:55-75`). ✅
- "Bypass is real" note present and honest (`REPORT.md:297-302`). ✅
- **Finding 1:** the "factory + factory-aware main" section conflates the param-free and
  param-bearing factory. ⚠️
- **Finding 2:** the four-function main is not labelled as the mutual variant. ⚠️
- No "spike only" banner on `REPORT.md` (Finding 6). ⚠️

---

## Positive Notes

- Every number reproduces to the byte; the `2 × delta` identity holding exactly is strong
  evidence the methodology is sound.
- Compiling from source (not reading prebuilt artifacts) is the right call and is documented.
- The reconcile test (`factory-reconcile.test.ts`) is exactly the "highest-value test in the
  spike" that `modular-test.md` §3.7 asked for: it proves the factory-computed address equals the
  harness main instance **and** that the reconciled sub is spendable (a real `pull` advances the
  clock and leaves the seed).
- The mutual-vs-v2 comparison is apples-to-apples (both factories take the commitment as a
  param) and correctly concludes that dropping mutual is strictly better with the same
  (non-)guarantee.
- The "bypass is real and cheap" note (`REPORT.md:297-302`) is the honesty `modular-test.md`
  §3.7 demands — it does not overclaim the factory as consensus-mandatory.
- The aux contracts are correctly param-free and the minimal-cancel interlock is implemented as
  designed.

---

## Recommendations

1. **(Important)** Fix `REPORT.md:160-178` — state clearly that the section is the **mutual**
   scheme with the **commitment-as-param** factory, not a param-free one.
2. **(Important)** Label the four-function / factory-aware tables as **mutual (§3.1)** and the
   v2 table as **non-mutual (§3.7)**.
3. **(Minor)** Delete or `.gitignore` `packages/contracts/experiments/` before archiving.
4. **(Minor)** Exclude the `artifacts/*.artifact.ts` `updatedAt` churn from the archive commit.
5. **(Nice to have)** Add a "spike only — not a production contract" banner to `REPORT.md`.
6. **(Nice to have)** Add VM tests for the aux governance functions and the aux-count negative
   cases (Test Coverage gaps 1–3). Not required for the go/no-go.

## Issues to Create in Taiga

None. This is a spike with no linked backlog item (`proposal.md:36`), and no critical/important
*code* defect was found. The two "Important" items are documentation accuracy and can be handled
in the archive commit.

---

## Archive Readiness

**Ready to archive?**: **Yes — with conditions.**

- [x] All tasks in `tasks.md` checked (1.1–4.3 all `[x]`).
- [x] Delta specs reflect the actual implementation (12/12 scenarios verified).
- [x] No spec divergences remaining.
- [x] Isolation holds — no **tracked** file outside the two scratch dirs changed.
- [x] Measurement reproduced; go/no-go (GO) decided solely by `pull`.
- [x] The archived spec's `Purpose` is still `TBD` — **update it** before/at archive.
- [ ] (Condition) Fix the `REPORT.md` prose (Findings 1–2).
- [ ] (Condition) Remove/ignore the untracked `experiments/` dir (Finding 4).
- [ ] (Condition) Commit `modular-test.md` (the brief) or ignore it explicitly.

The change can be safely archived once the two `REPORT.md` prose fixes and the
`experiments/` cleanup are done. None of the open items affect the spec, the measurement, or the
go/no-go.
