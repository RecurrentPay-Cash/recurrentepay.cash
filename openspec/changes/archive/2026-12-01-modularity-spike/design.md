# Design: Modularity spike — main/aux split

## Approach

`modular-test.md` §4 prescribes a **fast path** measurement before any full split:

1. Compile the monolith → note `bytecode.length / 2`.
2. Compile **main** (the monolith minus the six rare functions, keeping the helpers `pull`
   and `fund` need) → note `bytecode.length / 2`.
3. The difference ≈ the `pull` saving, because the redeem script rides in the input's
   scriptSig and `pull` uses the same inputs/outputs — only the redeem script shrinks.
4. Build representative valid `pull` and `fund` txs against each and record the
   **serialized tx size** to confirm there is no offsetting overhead.

The go/no-go number is **`pull`**. If it does not shrink meaningfully, stop.

## The fast-path `main` contract

`token-main.cash` is the monolith with the six rare functions removed:

| Kept (fast path) | Removed (rare / governance) |
|---|---|
| `pull` | `cancel` |
| `fund` | `modify` |
| | `setPkh` |
| | `withdraw` |
| | `reactivate` |
| | `migrate` |

Helpers kept: `readState`, `writeState`, `stateInputIndex`, `escrowInputIndex`, `totalIn`,
`isCategoryOf`, `perPeriodFee`, `settle`, `stateOk`, `fundsOk`, `paymentOk`, `tailOk`.
`isPresent` is **dropped** — neither `pull` (permissionless) nor `fund` (permissionless)
calls it. Constants (`COMMITMENT_SIZE`, `MUTABLE_NFT`, `SEED`, `SERVICE_FEE_PERCENT`,
`MIN_FEE_PER_PERIOD`) are unchanged.

Everything else is byte-for-byte the monolith's `pull`/`fund` and their shared helpers, so
the fast path is behaviourally identical to the monolith for those two functions. This is
the §4 fast path, **not** the §3.1 four-entry-point target design (`fundSettle`/`noSettle`/
`migrateCancel`/`create`) — that is the full split, out of scope for this spike (user
decision).

## Measurement methodology

- **Redeem-script bytes** = `artifact.bytecode.length / 2` for each contract.
- **Tx size** = `encodeTransaction(tx).length` (bytes) of a fully-built, VM-accepted
  transition. `pull` and `fund` are built against a real `MockNetworkProvider` with the
  canonical output layout (mirroring `test/helpers/harness.ts`).
- The harness is **copied** into `test/modular-test/` and made artifact-injectable; the
  original `test/helpers/harness.ts` is not edited (`modular-test.md` §7).
- Both contracts are compiled **from source at test time** (`cashc.compileFile`) so the
  measurement cannot drift from the `.cash` files.

### Expected shape of the result

```
pull tx size (main-only) ≈ monolith pull tx size − (monolith bytecode − main bytecode)
```

A `pull` tx has the same inputs and outputs under both contracts, so the only difference is
the redeem script in the covenant inputs' scriptSigs. The measurement test asserts this
relationship and reports the actual numbers.

## Invariants that must not weaken (modular-test.md §5)

The fast-path main must still reject, for `pull` and `fund`:

- a bad supportee/service payment amount or destination (`settle`'s output checks);
- state or escrow re-locked to the wrong script (`stateOk`/`fundsOk`);
- escrow omitted from the tx (`escrowInputIndex` requires it);
- a stray funds UTXO counted as escrow (`spendable = escrow − SEED`, co-created only);
- `fundsCategory == stateCategory`;
- the state NFT routed out through the cleanup tail (`tailOk`).

The spike does not weaken the monolith's guarantees for the functions it keeps; it only
**removes** functions (which the aux contracts would re-add in the full split).

## Isolation

- Scratch contracts: `packages/contracts/contracts/modular-test/` (subdirectory — the
  compile script globs `contracts/*.cash`, so it is invisible to the normal build).
- Scratch tests: `packages/contracts/test/modular-test/` (matched by the Jest glob, so they
  run with `pnpm --filter contracts test`; they are additive and touch no existing test).
- The real contracts, existing tests, txserver, `packages/shared` and the web app are not
  modified.

## Risks / open questions

- **Inlining.** CashScript may inline `settle`/helpers; the measured delta is the real one,
  not a hand estimate.
- **P2S.** P2S does not reduce per-tx size (aux bytes ride in the spending input); it only
  shrinks the resting aux UTXO. Not counted as a tx-size win.
- **Full split cost.** Total code goes up (duplicated helpers across main + aux + factory).
  The only possible win is the hot path — hence the go/no-go on `pull`.
