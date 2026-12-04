# Code Review: Modularity Spike — fast-path main vs monolith

**Date**: 2026-12-01
**Reviewer**: OpenCode Reviewer Agent
**Scope**: `openspec/changes/modularity-spike/` (proposal, design, tasks, spec),
`packages/contracts/contracts/modular-test/token-main.cash`,
`packages/contracts/contracts/modular-test/REPORT.md`,
`packages/contracts/test/modular-test/modularity.test.ts`,
`packages/contracts/test/modular-test/harness.ts`.
**Mode**: Full report. Read-only on code — no code/test/spec changes made. I restored two
`artifacts/*.artifact.ts` timestamp-only churn files created by running `pnpm compile` (see
Finding 3); that is the only write I performed outside this report.
**Suite status**: `test/modular-test/modularity.test.ts` — **8/8 green** (~82 s), reproduced
locally. `pnpm --filter contracts compile` — clean, scratch contract ignored.

---

## Summary

This is a **spike**: a scratch fast-path contract (`token-main.cash` = the monolith minus six
rare functions) plus a measurement test that compiles both contracts from source, builds a
valid `pull` and `fund` against each, and reports tx bytes and redeem-script bytes. The
implementation is faithful to `modular-test.md` §4 and to the spec in
`openspec/changes/modularity-spike/specs/contract-modularity/spec.md`.

I independently reproduced the numbers and they are **exact**:

| Function | Monolith tx B | Main tx B | Δ |
|---|---|---|---|
| `pull` | 4544 | 2292 | **2252** |
| `fund` | 4547 | 2295 | **2252** |
| redeem script | 1924 | 798 | **1126** |

`2 × 1126 = 2252` matches the measured `pull`/`fund` Δ exactly. The go/no-go is decided solely
by `pull` (≈ 49.6 % shrink) → **GO**, as the spec requires.

I diffed `token-main.cash` against the monolith: `pull`, `fund`, and every kept helper
(`readState`, `writeState`, `stateInputIndex`, `escrowInputIndex`, `totalIn`, `isCategoryOf`,
`perPeriodFee`, `settle`, `stateOk`, `fundsOk`, `paymentOk`, `tailOk`) are **byte-for-byte
identical**. `isPresent` is dropped; nothing else was removed or altered; the corrupted
`escrowInputIndex` body is fixed (it now matches the monolith exactly). The core claim holds.

**Verdict: approve-with-comments.** No correctness, security, or spec-compliance defect. The
comments are about a misleading measurement note and a documentation gap, neither of which
changes the verdict.

---

## Findings

### Must fix

None.

### Should fix

1. **The `build()`-is-VM-accepted claim is misleading** (`test/modular-test/modularity.test.ts:40`,
   `contracts/modular-test/REPORT.md:11-12`)
   - **What this is:** `txBytes` measures `tx.build().length / 2`, and `REPORT.md` says the txs
     are "VM-accepted before measuring".
   - **Problem:** `TransactionBuilder.build()` applies fee/implicit-burn checks only — it does
     **not** run the BCH VM (that is `debug()`/`send()`). So the measured `pull`/`fund` txs are
     *validly built*, not *VM-verified*, at the point of measurement. The claim overstates what
     the measurement path proves.
   - **Why it does not change the result:** the same file separately asserts VM acceptance via
     `send()` in `main accepts pull and fund (VM-accepted)` (line 97), and I ran it — green. So
     the txs are real and valid; only the wording is wrong.
   - **Fix:** reword `REPORT.md:11-12` to "both are validly built (fee/implicit-burn checked);
     VM acceptance is asserted separately by the `send()` test", or call `tx.debug()` before
     measuring. One sentence.

2. **`REPORT.md` does not say the §4 table is intentionally fast-path only**
   (`contracts/modular-test/REPORT.md:20-25`)
   - **What this is:** `modular-test.md` §4 defines a table with eight functions plus a totals
     row; `REPORT.md` fills only `pull` and `fund`.
   - **Problem:** The spec (`specs/contract-modularity/spec.md:64-82`) and the tasks
     (`tasks.md:30`) only require `pull`/`fund`, and `modular-test.md` §4 explicitly says to
     build `pull` first and **stop** if it does not shrink — so omitting the other six is
     correct. But a reader of `REPORT.md` alone cannot tell the omission is deliberate; it reads
     like an unfinished table.
   - **Fix:** add one line under the table: "`cancel`/`withdraw`/`reactivate`/`migrate`/
     `modify`/`setPkh` are out of scope for the fast-path spike per `modular-test.md` §4 ('build
     `pull` first … stop')."

### Nice to have

3. **`pnpm --filter contracts compile` rewrites the two tracked artifacts' `updatedAt`**
   (`packages/contracts/artifacts/*.artifact.ts`)
   - **What this is:** Running the normal compile (task 4.1) regenerates
     `token-subscription.artifact.ts` and `oracle-subscription.artifact.ts` with a new
     `updatedAt` timestamp — a 1-line diff each.
   - **Problem:** This is pre-existing repo behaviour, **not** caused by the spike. But it means
     "no file outside `contracts/modular-test/` and `test/modular-test/` changed" (task 4.3) is
     only true if the reviewer doesn't leave the compile churn staged. I restored both files to
     `HEAD`; `git status` is now clean of them.
   - **Fix:** none required for the spike. Note it so the archive commit doesn't accidentally
     include timestamp churn.

4. **`harness.ts` is a full copy, not a shared import** (`test/modular-test/harness.ts`)
   - **What this is:** The spike copy is 735 lines; the diff against `test/helpers/harness.ts`
     is only ~21 lines (injectable `artifact`, renamed import, doc comment).
   - **Problem:** `modular-test.md` §7 explicitly says "copy it, do not edit the original", so
     this is the prescribed approach, not a defect. Flagged only because a future reader may
     wonder why the two diverge.
   - **Fix:** none. The copy is correct and the original is untouched (verified).

---

## Spec Compliance

Requirement → status (spec: `openspec/changes/modularity-spike/specs/contract-modularity/spec.md`).

### Requirement: Fast-path main contract

| Scenario | Evidence | Status |
|---|---|---|
| Main exposes only the fast path | `modularity.test.ts:78-83`; `main.abi` = `['fund','pull']`; monolith still has all six | Compliant |
| Main keeps the monolith's constructor and commitment layout | `modularity.test.ts:85-91`; `constructorInputs` equal; `commitmentSize() == 121`; `readState`/`writeState` byte-identical (diff) | Compliant |
| Main is smaller than the monolith | `modularity.test.ts:93-95`; 798 B < 1924 B | Compliant |

### Requirement: Fast-path behaviour is preserved

| Scenario | Evidence | Status |
|---|---|---|
| Pull succeeds and recreates the covenant | `modularity.test.ts:97-104` (`send()` green); `pull` body byte-identical to monolith | Compliant |
| Fund succeeds and absorbs the top-up | `modularity.test.ts:97-104`; `fund` body byte-identical | Compliant |
| Omitting the escrow is rejected | `modularity.test.ts:106-117`; both assert `/escrow: missing co-created escrow input/` | Compliant |

### Requirement: Byte-size measurement

| Scenario | Evidence | Status |
|---|---|---|
| Pull tx size reported for both contracts | `modularity.test.ts:119-126`, `128-150`; 4544 vs 2292 | Compliant |
| Fund tx size reported for both contracts | `modularity.test.ts:128-150`; 4547 vs 2295 | Compliant |
| The pull saving tracks the bytecode delta | `modularity.test.ts:119-126`; asserts `monoPull − mainPull === 2 × (monoBytecode − mainBytecode)` | Compliant |

### Requirement: Go/no-go on the hot path

| Scenario | Evidence | Status |
|---|---|---|
| Recommendation follows the pull delta | `REPORT.md:41-46` — GO, decided solely by `pull` (2252 B, ≈ 49.6 %) | Compliant |

### Requirement: Isolation

| Scenario | Evidence | Status |
|---|---|---|
| Normal build ignores the scratch contracts | `pnpm --filter contracts compile` output: only `oracle-subscription` + `token-subscription`; no scratch artifact emitted | Compliant |
| Existing tests are untouched | `git status --porcelain` shows only untracked `modular-test.md`, `openspec/changes/modularity-spike/`, `contracts/modular-test/`, `test/modular-test/`; no tracked file modified | Compliant |

**Spec Compliance: 12/12 scenarios (100 %).** The tester's 12/12 claim is verified.

---

## Correctness of the fast-path main

Diffed `contracts/modular-test/token-main.cash` against `contracts/token-subscription.cash`:

- `pull` (main `316-350` vs monolith `331-365`) — **identical**.
- `fund` (main `355-376` vs monolith `489-510`) — **identical**.
- Helpers `readState`, `writeState`, `stateInputIndex`, `escrowInputIndex`, `totalIn`,
  `isCategoryOf`, `perPeriodFee`, `settle`, `stateOk`, `fundsOk`, `paymentOk`, `tailOk` — the
  only diff is the `totalIn` doc comment (trimmed to the `fund`-only use) and the removed
  `isPresent` block. Code is byte-for-byte the monolith's.
- `isPresent` — **dropped**, and neither `pull` nor `fund` calls it (grep confirms only the
  explanatory comment remains).
- Corrupted `escrowInputIndex` — **fixed**; main `171-185` now matches monolith `184-198`
  exactly (the pasted `isPresent` fragment is gone; the file compiles).
- Constants (`COMMITMENT_SIZE`, `MUTABLE_NFT`, `SEED`, `SERVICE_FEE_PERCENT`,
  `MIN_FEE_PER_PERIOD`) — unchanged.
- `paymentOk` is kept even though `pull`/`fund` don't call it directly; it is harmless dead
  weight in a spike artifact and does not affect the measured delta materially (the spike's
  point is the *removed* functions). Not a finding.

**No accidental removal or alteration found.**

---

## Measurement soundness

- **Compiled from source** — `compileFile` on both `.cash` paths at test time
  (`modularity.test.ts:23-27, 65-66`). Numbers cannot drift from the sources. ✅
- **Redeem-script size** — measured as `Contract.bytecode.length / 2`
  (`modularity.test.ts:37`), the constructor-resolved on-chain script, **not**
  `artifact.bytecode` (which carries source maps). `REPORT.md:37-39` documents this explicitly
  and correctly. ✅
- **`2 × bytecode delta`** — correct and well-justified: a `pull`/`fund` tx has two covenant
  inputs (state + escrow), each carrying the redeem script in its scriptSig; inputs/outputs are
  otherwise equal. `2 × 1126 = 2252`, matching the measured Δ exactly (`modularity.test.ts:119-126`).
  ✅
- **VM-accepted before measuring** — the txs are built and the same scenarios are separately
  asserted VM-accepted via `send()` (`modularity.test.ts:97-104`, green). The `build()`-only
  measurement wording is imprecise (Finding 1) but the underlying txs are valid. ⚠️ (wording)
- **Go/no-go decided solely by `pull`** — `REPORT.md:41-46`; `pull` is the only deciding number,
  per spec and `modular-test.md` §4. ✅
- **Methodology faithful to §4** — compile monolith → compile main → difference ≈ pull saving →
  build representative txs to confirm no offsetting overhead. ✅

---

## Isolation (modular-test.md §7)

`git status --porcelain` (after restoring compile timestamp churn):

```
?? modular-test.md
?? openspec/changes/modularity-spike/
?? packages/contracts/contracts/modular-test/
?? packages/contracts/test/modular-test/
```

- No tracked file outside `contracts/modular-test/` and `test/modular-test/` is modified. ✅
- The real contracts (`token-subscription.cash`, `oracle-subscription.cash`), the existing test
  suite, the txserver, `packages/shared`, and the web app are untouched. ✅
- `pnpm --filter contracts compile` emits **no** scratch artifact (only the two real contracts). ✅
- `test/helpers/harness.ts` is **not** edited (the spike uses its own copy). ✅

---

## Code quality / security

This is a spike artifact; production hardening is out of scope. Nothing in the scratch contract
or test would mislead a reader of the report, beyond the `build()`-vs-VM wording (Finding 1).
The scratch contract carries a clear `SPIKE ARTIFACT — NOT a production contract` banner
(`token-main.cash:6-12`), and `REPORT.md` clearly scopes itself to the fast path and flags the
full-split trust seam (`REPORT.md:48-68`). No hardcoded secrets, no input-validation gaps
introduced (the code is the monolith's verbatim).

---

## Documentation

- `REPORT.md` numbers match the reproduced run **exactly** (4544/2292/2252, 4547/2295/2252,
  1924/798/1126). ✅
- Go/no-go is stated and correctly tied to `pull`. ✅
- Trust-seam note is present and accurate (`REPORT.md:48-68`). ✅
- The `modular-test.md` §4 table is complete **for the fast path** (`pull`, `fund`, redeem
  totals row); the other six functions are intentionally out of scope but the report does not
  say so (Finding 2). ⚠️

---

## Positive Notes

- The measurement is exact and reproducible; the `2 × delta` identity holding to the byte is
  strong evidence the methodology is sound.
- Compiling from source (not reading prebuilt artifacts) is the right call and is documented.
- The harness copy is minimal (21-line diff) and the original is untouched.
- `REPORT.md` correctly distinguishes the fast-path spike from the §3.1 four-entry-point target
  and flags the new trust seam — exactly the honesty `modular-test.md` §6.7 asks for.
- The corrupted `escrowInputIndex` was fixed cleanly and matches the monolith.

---

## Recommendations

1. (Should fix) Reword the `REPORT.md` "VM-accepted before measuring" line to distinguish
   `build()` from VM evaluation.
2. (Should fix) Add one line to `REPORT.md` stating the §4 table is fast-path-only by design.
3. (Nice to have) Note the compile `updatedAt` churn so the archive commit excludes it.

## Issues to Create in Taiga

None. This is a spike with no linked backlog item (`proposal.md:36`), and no
critical/important defect was found. The two "should fix" items are documentation wording and
can be handled in the archive commit.

---

## Archive Readiness

**Ready to archive?**: **Yes** (with the two wording comments optionally addressed first).

- [x] All tasks in `tasks.md` checked (1.1–4.3 all `[x]`).
- [x] Delta specs reflect the actual implementation (12/12 scenarios verified).
- [x] No spec divergences remaining.
- [x] Isolation holds — no tracked file outside the two scratch dirs changed.
- [x] Measurement reproduced; go/no-go (GO) decided solely by `pull`.
- [ ] (Optional) `REPORT.md` wording fixes (Findings 1–2) before or in the archive commit.

The change can be safely archived. The only open items are documentation wording and do not
affect the spec, the measurement, or the go/no-go.
