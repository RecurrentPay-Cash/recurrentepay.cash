# contract-modularity Specification

## Purpose

Spike spec for the main/aux split of the token subscription (`modular-test.md`). It
records the requirements for the **fast-path main contract** (the monolith minus the six rare
functions) and the **byte-size measurement** that decides the go/no-go: whether the hot-path
transactions (`pull`, `fund`) shrink when the rare functions move out of the monolith. The
spike concluded **GO** — `pull` shrinks ~49–54 % depending on the main variant — and the
measurements live in `packages/contracts/contracts/modular-test/REPORT.md`. This is a scratch
spike; it does not modify the real contracts, tests, txserver, `packages/shared`, or the web app.

## Requirements

### Requirement: Fast-path main contract

`packages/contracts/contracts/modular-test/token-main.cash` SHALL hold the **fast path** of
the token subscription: the monolith (`token-subscription.cash`) with the six rare functions
**removed** and the helpers `pull` and `fund` need **kept**. The contract SHALL keep the same
constructor (`TokenSubscription(bytes32 stateCategory)`), the same 121-byte commitment
layout, the same output layout, and the same gates as the monolith for the functions it
keeps. It SHALL expose exactly the functions `pull` and `fund`.

#### Scenario: Main exposes only the fast path

- **GIVEN** the compiled `token-main.cash`
- **WHEN** its ABI is inspected
- **THEN** it has exactly the functions `pull` and `fund`, and none of `cancel`, `modify`,
  `setPkh`, `withdraw`, `reactivate`, `migrate`

#### Scenario: Main keeps the monolith's constructor and commitment layout

- **GIVEN** the compiled `token-main.cash`
- **WHEN** its constructor and `readState`/`writeState` are compared to the monolith
- **THEN** the constructor is `TokenSubscription(bytes32 stateCategory)` and the commitment
  is 121 bytes with the identical field layout

#### Scenario: Main is smaller than the monolith

- **GIVEN** the compiled bytecode of `token-main.cash` and `token-subscription.cash`
- **WHEN** their sizes are compared
- **THEN** the main bytecode is strictly smaller than the monolith bytecode

### Requirement: Fast-path behaviour is preserved

For the functions it keeps, the main contract SHALL enforce the same invariants as the
monolith: co-creation of the escrow input, escrow locked to the covenant, seed retention,
`fundsCategory != stateCategory`, the `settle()` output checks, and the cleanup tail.

#### Scenario: Pull succeeds and recreates the covenant

- **GIVEN** a due subscription with sufficient escrow
- **WHEN** `pull` is submitted against the main contract
- **THEN** the transaction is accepted, the supportee receives `m · amount − fee`, the
  service receives `fee`, and the covenant is recreated with `lastPeriodTime += m·period`

#### Scenario: Fund succeeds and absorbs the top-up

- **GIVEN** a live subscription
- **WHEN** `fund` is submitted against the main contract with a contribution
- **THEN** the transaction is accepted, the state is unchanged, and the escrow is recreated
  with the increased balance

#### Scenario: Omitting the escrow is rejected

- **GIVEN** a subscription whose escrow is not included as an input
- **WHEN** `pull` or `fund` is submitted against the main contract
- **THEN** the contract rejects the transaction (co-creation check)

### Requirement: Byte-size measurement

The spike SHALL produce a measurement test that compiles both contracts from source, builds
representative valid `pull` and `fund` transactions against each, and records **serialized
tx size** and **redeem-script (bytecode) size**.

#### Scenario: Pull tx size is reported for both contracts

- **GIVEN** a valid `pull` transaction built against the monolith and against the main
  contract
- **WHEN** both are serialized with `encodeTransaction`
- **THEN** the test records both byte sizes and their difference

#### Scenario: Fund tx size is reported for both contracts

- **GIVEN** a valid `fund` transaction built against the monolith and against the main
  contract
- **WHEN** both are serialized with `encodeTransaction`
- **THEN** the test records both byte sizes and their difference

#### Scenario: The pull saving tracks the bytecode delta

- **GIVEN** the monolith and main bytecode sizes and the two `pull` tx sizes
- **WHEN** the measurement is evaluated
- **THEN** the `pull` tx-size difference is consistent with the bytecode difference (the
  redeem script rides in the input's scriptSig and the inputs/outputs are otherwise equal)

### Requirement: Go/no-go on the hot path

The spike SHALL state a go/no-go recommendation whose sole deciding number is `pull`.

#### Scenario: Recommendation follows the pull delta

- **GIVEN** the measured `pull` tx-size delta
- **WHEN** the spike report is written
- **THEN** it recommends **go** only if `pull` shrinks meaningfully, and **no-go** otherwise

### Requirement: Isolation

The spike SHALL NOT modify the real contracts, the existing test suite, the txserver,
`packages/shared`, or the web app. Scratch contracts SHALL live in
`packages/contracts/contracts/modular-test/` (invisible to the compile script's
`contracts/*.cash` glob) and scratch tests in `packages/contracts/test/modular-test/`.

#### Scenario: Normal build ignores the scratch contracts

- **GIVEN** the scratch contract in `contracts/modular-test/`
- **WHEN** `pnpm --filter contracts compile` runs
- **THEN** it compiles only `contracts/*.cash` and does not emit an artifact for the scratch
  contract

#### Scenario: Existing tests are untouched

- **GIVEN** the spike's scratch test directory
- **WHEN** the change is reviewed
- **THEN** no file under `packages/contracts/test/` outside `test/modular-test/` and no file
  under `packages/contracts/contracts/` outside `contracts/modular-test/` has changed
