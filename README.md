# RecurrentPay.Cash

Recurring payments on Bitcoin Cash. A subscription is a **stateful covenant UTXO**: the contract
enforces amount, period and payment destinations on-chain, a transaction server triggers the pulls,
and both parties keep self-custody the whole way. Payments land in the supportee's wallet
automatically — no claim step, no custodian holding the funds.

Built for **BCH BLAZE 2026** (Nov 14–22, Mainnet Track).

> **Status: work in progress.** The contracts are **unfinished** and the specs are still being
> **tweaked**. Nothing here is ready to hold real value. See [Status](#status) below.

---

## Status

### Contracts are unfinished

`packages/contracts/contracts/token-subscription.cash` implements the state machine, but two
accepted design changes are **not yet implemented**, and the spec/code divergences they create are
still open:

| Item | State |
|---|---|
| `pull`, `cancel`, `modify`, `setPkh`, `fund`, `withdraw`, `migrate` | Implemented, tested |
| **Escrow identity** (co-created outpoint, 1-unit seed) | **Not implemented** — see `openspec/changes/recurrent-pay-mvp/design-changes-escrow-and-reactivate.md` § Change 1 |
| **`reactivate` redesign** (no `settle()`, pay the whole escrow, grid-aligned) | **Not implemented** — the contract still uses the old `settle()`-based version, § Change 2 |
| `oracle-subscription.cash` (BCH, USD-denominated) | **Not started** — blocked on the `settle()` oracle-coupling decision (`design.md` § Oracle coupling of `settle()`) |
| `migrate` tests | 3 `it.todo` placeholders in `test/transfers.test.ts` |

The escrow-identity gap is the one to care about: today the covenant's funds UTXO is identified
only by `totalIn(fundsCategory)`, so a supporter can fund with two UTXOs, cancel including only the
small one, pay the supportee nothing, and strand the rest. Change 1 fixes it; until then, treat the
funding path as untrusted.

### Specs need tweaking

The OpenSpec change `openspec/changes/recurrent-pay-mvp/` is the source of truth, and it is
mid-revision. Known divergences to resolve:

- `specs/subscription-contract/spec.md` still says `reactivate` "SHALL invoke `settle()`" — that
  requirement must be removed (Change 2).
- The same spec's "resulting balance ≥ `amount`" gate is superseded by Change 2's gate
  (`escrow < payable` **and** `newFunds ≥ amount`).
- `design.md` needs the `reserved` matrix updated (reactivate added), the mode A/B description
  corrected (mode A prepays via a direct output after reactivate), and the security notes extended
  (escrow identity + the residual stray-send footgun).
- The `−1` spendable rule (`spendable = totalIn − 1`) touches **every** settlement caller once
  Change 1 lands — the highest-risk off-by-one in the codebase.

### Test suite

The contract test suite passes, but it is slow (~25 min wall clock) because the CashScript
`MockNetworkProvider` re-evaluates the full script on every spend. Tests are run individually or
per-file during development; a full `pnpm test` is a background job.

The suite runs with a raised Jest timeout (`--testTimeout=900000`) because the default 5 s kills any
test that spends a covenant more than once.

---

## Stack

Monorepo with **pnpm workspaces**. Node ≥ 20.10.

| Layer | Technology | State |
|---|---|---|
| Contracts | CashScript 0.14 (`cashc`), `@bitauth/libauth` | Present — token contract only |
| Contract tests | Jest 29 + `ts-jest`, CashScript `MockNetworkProvider` | Present |
| Shared | TypeScript — commitment re-export, escrow/fee helpers, derived-state engine | Present |
| TxServer | NestJS, Postgres (TypeORM), Electrum/Fulcrum watcher | **Slice 3a** (real Electrum/Fulcrum watcher, discovery + genesis validation, derived-state cache, token pull executor + scheduler, `/health`; no oracle/BCH pull, API or cancel paths yet) |
| Web app | Next.js, Tailwind, WizardConnect | Planned |
| Dev chain | chipnet (faucet: <https://chipnet.cash/>) | — |
| Demo chain | mainnet (one verified pull required by the Mainnet Track) | — |

### Layout

```
packages/contracts/          CashScript contracts + Jest suite
  contracts/token-subscription.cash
  src/commitment.ts          commitment codec + reference settlement arithmetic
  test/                      lifecycle, settle, transfers, scam, commitment
packages/shared/             shared off-chain domain (re-exports the contract codec)
  src/escrow.ts              escrow derivation (co-created input, seed excluded)
  src/derived-state.ts       derived-state engine (n/m/payable/owedPreSettle/status)
apps/txserver/               NestJS txserver — Slice 3a
  src/watcher/               ChainWatcher interface + Electrum/Fulcrum client (mock for tests)
  src/discovery/             genesis validation + subscription tracking + 0-conf re-derive
  src/subscription/          derived-state cycle + cache repository
  src/pull/                  token pull executor + `pull` repository
  src/scheduler/             due scan → pull; buffer warning; config-guarded interval loop
  src/db/                    TypeORM entities + migrations (`subscription`, `pull` tables)
openspec/changes/recurrent-pay-mvp/
  proposal.md  design.md  tasks.md  specs/  design-changes-escrow-and-reactivate.md
```

### Commands

```bash
pnpm install

pnpm --filter contracts build   # compile the .cash contracts to artifacts/
pnpm --filter contracts test    # Jest + MockNetworkProvider (slow; ~25 min)
pnpm --filter shared test       # escrow / fee / derived-state parity tests (fast)

pnpm --filter txserver test    # txserver tests (ephemeral SQLite — no Postgres needed)
pnpm --filter txserver dev     # run the txserver (needs DATABASE_URL; CHAIN_WATCHER=mock to skip the node)
pnpm --filter txserver migration:run   # create/refresh the `subscription` and `pull` tables
```

The txserver is at **Slice 3a**: it watches the covenant address over a real Electrum/Fulcrum
connection (0-conf), validates a subscription's genesis transaction before tracking it, derives
subscription state and caches it in Postgres, **builds and broadcasts the token `pull`** for due
subscriptions (with a service-presence input and per-boundary idempotency), runs a config-guarded
due-pull scheduler, and serves `GET /health`. The BCH/oracle pull path, the REST API and the cancel
paths are not implemented yet — see [`apps/txserver/README.md`](apps/txserver/README.md).

Run a single test while developing — it is orders of magnitude faster than the full suite:

```bash
cd packages/contracts
node --experimental-vm-modules ./node_modules/jest/bin/jest.js \
  --config jest.config.mjs --testPathPattern "settle" --testNamePattern "reserved"
```

---

## Design in one paragraph

One mutable NFT carries the whole subscription state in a ~121-byte commitment (limit 128). Every
state-changing function is `gate → settle → delta`, sharing a single `settle()` core that computes
`n = truncate((tx.time − lastPeriodTime) / period)` elapsed periods and `m = min(n, floor(balance /
amount))` periods the balance actually covers, pays `m · amount`, and advances the clock by
`m · period` — **never by `n`**, so arrears stay visible and a zero-balance subscription can never
advance its own clock. `reactivate` is the only function that forgives arrears. Active/paused is
derived (`balance ≥ payable`), not stored. Authorisation is **presence-always**: an action is
authorised by an input spending the actor's address, so no signatures appear in the unlocks and
multisig/DAO actors work for free. Full rationale and rejected alternatives: `design.md`.

---

## Pre-work disclosure (hackathon rules)

Per the BCH BLAZE 2026 rules, work done before the event is disclosed:

- **Pre-hackathon work (Nov 10–13):** the CashScript contracts and their test suite
  (`packages/contracts/contracts/` and `packages/contracts/test/`) were built ahead of the event in
  a **separate repository** (`recurrentpay-contracts`) and forked into this monorepo at kickoff.
  This is the **only** pre-existing work.
- **Hackathon work (Nov 14–22):** everything else — monorepo foundation, txserver, web app,
  end-to-end runs, deployment, and submission.

The contracts are also **unfinished** (see [Status](#status)): the implementation continues during
the event, so the pre-work is a starting point, not a finished deliverable.

### No demo of the pre-work — and why

The hackathon rules ask for a demo of the disclosed pre-work. **We are not providing one, because
the pre-work is not in a demoable state:** the two accepted design changes above are unimplemented,
the oracle contract does not exist, and the escrow-identity gap means the funding path is not
trustworthy. Recording a demo of a contract we already know is exploitable would misrepresent it.

Instead, the **test suite is the evidence of the pre-work**. It is the honest artifact: it shows
exactly what the contract does today, including the parts that are still wrong.

```bash
pnpm install
pnpm --filter contracts test
```

The suite runs against CashScript's `MockNetworkProvider` — a real script evaluator, not mocks of
the contract — and covers the state machine end to end: settlement arithmetic, the `reserved`
matrix, n-period catch-up, the arrears rules, transfers, and the scam scenarios (supportee
early-cancel, worker non-payment, clock-advance-while-unfunded). Every scenario is derived from
`openspec/changes/recurrent-pay-mvp/specs/`.

It is slow (~25 min wall clock) because the provider re-evaluates the full script on every spend.
Run a single scenario while reviewing:

```bash
cd packages/contracts
node --experimental-vm-modules ./node_modules/jest/bin/jest.js \
  --config jest.config.mjs --testPathPattern "scam"
```

A live demo on chipnet, and the required mainnet pull, come with the hackathon work (tasks 10.1 and
12.3) — once the contracts are worth demonstrating.

---

## The `bch-dev` skill

This repo ships `skill/bch-dev/` — an agent skill for Bitcoin Cash development. It is a **tool meant
to be used at this hackathon**, not part of the product.

It bundles the BCH-specific knowledge that is easy to get wrong: CashScript and CashTokens, the
Fulcrum and Chaingraph indexers, Libauth, XO Stack, Wizard Connect, and the VM/opcode changes that
matter for covenants (VM Limits, P2S, loops, functions). `SKILL.md` is a decision-making map;
`reference/` holds the per-tool detail.

**Feel free to use it.** Two ways:

- **As an agent skill** — point your agent at `skill/bch-dev/SKILL.md`. It is written to be loaded
  when a task involves BCH contracts, wallets, or indexer setup.
- **As documentation** — read it directly, or lift the reference files for your own project.

The same goes for the **WIP contracts** in `packages/contracts/`. They are unfinished (see
[Status](#status)), but the commitment codec, the `settle()` arithmetic, and the test harness are
all reusable if you are building something similar. Take what is useful; check the Status section
first so you know which parts are trustworthy.

---

## License

Released into the public domain under **The Unlicense**. See `LICENSE`.

Third-party dependencies keep their own licenses; the notable one is
**WizardConnect** (`@wizardconnect/*`), which is **LGPL-3.0-or-later** and is used
unmodified as an npm dependency (it does not relicense this project). See
`THIRD_PARTY_NOTICES.md`.
