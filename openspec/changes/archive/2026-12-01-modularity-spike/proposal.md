# Proposal: Modularity spike — main/aux split of the token subscription

## Why

The token subscription is a single monolith: every spend carries the **whole** redeem
script in the input's scriptSig, so the hot-path transactions (`pull`, `fund`) pay for
bytecode they never execute (`cancel`, `modify`, `setPkh`, `withdraw`, `reactivate`,
`migrate`). `modular-test.md` asks whether splitting the contract into a **main** contract
(the always-needed fast path) plus rare-function aux contracts makes the hot path smaller.

This is a **spike**: the only number that decides go/no-go is **`pull`**. If `pull` does not
shrink meaningfully, stop. It is a design question, not a hard cost problem.

## What Changes

- **New scratch contract** `packages/contracts/contracts/modular-test/token-main.cash` — the
  **fast path**: the monolith minus the six rare functions, keeping exactly the helpers
  `pull` and `fund` need. Same constructor (`TokenSubscription(bytes32 stateCategory)`),
  same commitment layout, same output layout, same gates as the monolith.
- **A measurement test** that compiles both contracts, builds representative valid `pull`
  and `fund` transactions against each, and records **serialized tx size** and
  **redeem-script (bytecode) size**.
- **A byte-size report** (the §4 table of `modular-test.md`) plus a **go/no-go**
  recommendation.

## Impact

- **Affected specs:** `openspec/changes/modularity-spike/specs/contract-modularity/spec.md`
- **Affected code (spike scratch only):**
  - `packages/contracts/contracts/modular-test/token-main.cash` (new)
  - `packages/contracts/test/modular-test/` (new — measurement test + adapted harness)
- **Explicitly NOT touched** (per `modular-test.md` §7 Isolation): the real contracts
  (`packages/contracts/contracts/token-subscription.cash`, `oracle-subscription.cash`), the
  existing test suite, the txserver, `packages/shared`, and the web app. The normal compile
  script globs `contracts/*.cash`, so the scratch subdirectory is invisible to it.
- **Linked Taiga stories:** none — spike only, no backlog item.
