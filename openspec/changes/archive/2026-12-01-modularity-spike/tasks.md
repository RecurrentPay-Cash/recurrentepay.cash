# Tasks: Modularity spike — main/aux split

**Spike only.** Do not touch the real contracts, the existing test suite, the txserver,
`packages/shared`, or the web app (`modular-test.md` §7). The only go/no-go number is `pull`.

## 1. Main contract (fast path)

- [x] 1.1 Write `packages/contracts/contracts/modular-test/token-main.cash` — the monolith
  minus the six rare functions (`cancel`, `modify`, `setPkh`, `withdraw`, `reactivate`,
  `migrate`), keeping the helpers `pull`/`fund` need (`readState`, `writeState`,
  `stateInputIndex`, `escrowInputIndex`, `totalIn`, `isCategoryOf`, `perPeriodFee`,
  `settle`, `stateOk`, `fundsOk`, `paymentOk`, `tailOk`); drop `isPresent`
- [x] 1.2 Fix the corrupted `escrowInputIndex` body (the pasted `isPresent` fragment) so the
  file compiles
- [x] 1.3 Compile `token-main.cash`; assert it exposes exactly `pull` and `fund`

## 2. Measurement test (TDD)

- [x] 2.1 Copy `test/helpers/harness.ts` into `test/modular-test/` and make the artifact
  injectable (monolith vs. main); do **not** edit the original
- [x] 2.2 Write the failing measurement test: compile both contracts from source, build a
  valid `pull` and a valid `fund` against each, record tx bytes + bytecode bytes
- [x] 2.3 Assert the main bytecode is strictly smaller than the monolith bytecode
- [x] 2.4 Assert the `pull` tx-size delta tracks the bytecode delta
- [x] 2.5 Assert the main contract accepts `pull` and `fund` and rejects a missing escrow
- [x] 2.6 Run the test; capture the numbers

## 3. Report

- [x] 3.1 Fill the `modular-test.md` §4 table (`pull`, `fund` × monolith/main/Δ) + totals
  row (main + aux bytecode vs. monolith bytecode)
- [x] 3.2 Write the go/no-go recommendation (decided by `pull`)

## 4. Verify

- [x] 4.1 `pnpm --filter contracts compile` ignores the scratch contract (no artifact emitted)
- [x] 4.2 `pnpm --filter contracts test` runs the scratch test without touching existing tests
- [x] 4.3 Confirm no file outside `contracts/modular-test/` and `test/modular-test/` changed
