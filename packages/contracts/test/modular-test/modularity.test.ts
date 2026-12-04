/**
 * Spec: contract-modularity/spec.md — "Fast-path main contract", "Fast-path
 * behaviour is preserved", "Byte-size measurement", "Go/no-go on the hot path".
 *
 * Spike measurement (`modular-test.md` §4): compile the monolith and the
 * fast-path `modular-test/token-main.cash` from source, build a representative
 * valid `pull` and `fund` against each, and record the serialized tx size and the
 * redeem-script (bytecode) size. The go/no-go number is `pull`.
 *
 * Both contracts are compiled **from source at test time** so the measurement
 * cannot drift from the `.cash` files. The main contract is not emitted by
 * `scripts/compile.mjs` (it globs `contracts/*.cash`), so it has no prebuilt
 * artifact — `compileFile` is the single source for both.
 */
import { compileFile } from 'cashc';
import { Contract, MockNetworkProvider, type Artifact } from 'cashscript';
import { MODE_B, randomCategory, scenario, type Scenario } from './harness.js';
import { requireError } from '../helpers/expect.js';

const T = 1_764_000_000;
const DAY = 86_400;

const MONOLITH_SRC = new URL('../../contracts/token-subscription.cash', import.meta.url);
const MAIN_SRC = new URL('../../contracts/modular-test/token-main.cash', import.meta.url);

/** Compile a `.cash` file to an artifact (the same call `scripts/compile.mjs` makes). */
const compile = (url: URL): Artifact => compileFile(url.pathname);

/**
 * Redeem-script bytes as they ride in a scriptSig.
 *
 * `artifact.bytecode` is the compiler's bytecode **with source maps**, so its
 * length is not the on-chain size. The real redeem script is the constructor-
 * resolved contract bytecode, which `Contract.bytecode` (hex) exposes; its
 * length in bytes is `contract.bytecode.length / 2`.
 */
const redeemBytes = (contract: Contract): number => contract.bytecode.length / 2;

/** Serialized size of a fully-built (VM-checked) transaction, in bytes. */
const txBytes = (tx: { build(): string }): number => tx.build().length / 2;

/**
 * Build a representative valid `pull` against `artifact` and return its
 * serialized size. The scenario parameters mirror `test/pull.test.ts`
 * (mode B, amount 10, period 1 day, escrow 101, creation time T).
 */
const pullBytes = (artifact: Artifact): number => {
  const sub = scenario({ mode: MODE_B, amount: 10n, period: DAY, escrow: 101n, creationTime: T, artifact });
  sub.advance(DAY);
  return txBytes(sub.pull());
};

/** Build a representative valid `fund` against `artifact` and return its size. */
const fundBytes = (artifact: Artifact): number => {
  const sub = scenario({ mode: MODE_B, amount: 10n, period: DAY, escrow: 101n, creationTime: T, artifact });
  return txBytes(sub.fund(30n));
};

/** A scenario whose terms match `test/pull.test.ts` / `test/fund.test.ts`. */
const base = (artifact: Artifact): Scenario =>
  scenario({ mode: MODE_B, amount: 10n, period: DAY, escrow: 101n, creationTime: T, artifact });

describe('modularity spike — fast-path main vs monolith', () => {
  // Compile once; both contracts are the source of truth for every assertion.
  const monolith = compile(MONOLITH_SRC);
  const main = compile(MAIN_SRC);

  // A throwaway provider just to resolve the constructor and read the real
  // on-chain redeem-script size (`Contract.bytecode`).
  const resolve = (artifact: Artifact): Contract =>
    new Contract(artifact, [randomCategory()], {
      provider: new MockNetworkProvider({ vmTarget: 'BCH_2026_05' }),
      contractType: 'p2sh32',
    });
  const monoBytecode = redeemBytes(resolve(monolith));
  const mainBytecode = redeemBytes(resolve(main));

  it('main exposes exactly pull and fund', () => {
    expect(main.abi.map((f) => f.name).sort()).toEqual(['fund', 'pull']);
    expect(monolith.abi.map((f) => f.name)).toEqual(
      expect.arrayContaining(['cancel', 'modify', 'setPkh', 'withdraw', 'reactivate', 'migrate']),
    );
  });

  it('main keeps the monolith constructor and 121-byte commitment layout', () => {
    expect(main.constructorInputs).toEqual(monolith.constructorInputs);
    expect(main.constructorInputs).toEqual([{ name: 'stateCategory', type: 'bytes32' }]);
    // The commitment codec is byte-for-byte the monolith's; the harness encodes
    // 121 bytes and both contracts accept the same `stateOutput` layout.
    expect(base(main).commitmentSize()).toBe(121);
  });

  it('main bytecode is strictly smaller than the monolith bytecode', () => {
    expect(mainBytecode).toBeLessThan(monoBytecode);
  });

  it('main accepts pull and fund (VM-accepted)', async () => {
    const pullSub = base(main);
    pullSub.advance(DAY);
    await expect(pullSub.pull().send()).resolves.toBeDefined();

    const fundSub = base(main);
    await expect(fundSub.fund(30n).send()).resolves.toBeDefined();
  });

  it('main rejects a pull that omits the escrow input', async () => {
    const sub = scenario({ mode: MODE_B, amount: 10n, period: DAY, escrow: 0n, creationTime: T, artifact: main });
    sub.advance(DAY);
    const { message } = await requireError(sub.pull());
    expect(message).toMatch(/escrow: missing co-created escrow input/);
  });

  it('main rejects a fund that omits the escrow input', async () => {
    const sub = scenario({ mode: MODE_B, amount: 10n, period: DAY, escrow: 0n, creationTime: T, artifact: main });
    const { message } = await requireError(sub.fund(0n));
    expect(message).toMatch(/escrow: missing co-created escrow input/);
  });

  it('the pull tx-size delta tracks the bytecode delta', () => {
    const monoPull = pullBytes(monolith);
    const mainPull = pullBytes(main);
    // A `pull` tx has the same inputs and outputs under both contracts; the only
    // difference is the redeem script riding in the covenant inputs' scriptSigs.
    // Two covenant inputs ⇒ the tx shrinks by 2× the bytecode delta.
    expect(monoPull - mainPull).toBe(2 * (monoBytecode - mainBytecode));
  });

  it('reports the byte-size table', () => {
    const monoPull = pullBytes(monolith);
    const mainPull = pullBytes(main);
    const monoFund = fundBytes(monolith);
    const mainFund = fundBytes(main);

    const rows = [
      { fn: 'pull', monolith: monoPull, main: mainPull },
      { fn: 'fund', monolith: monoFund, main: mainFund },
    ];

    console.log('\nmodular-test.md §4 — fast-path measurement (bytes)');
    console.log('function | monolith tx B | main tx B | Δ');
    for (const r of rows) {
      console.log(`${r.fn.padEnd(8)} | ${String(r.monolith).padStart(13)} | ${String(r.main).padStart(9)} | ${r.monolith - r.main}`);
    }
    console.log(`redeem   | ${String(monoBytecode).padStart(13)} | ${String(mainBytecode).padStart(9)} | ${monoBytecode - mainBytecode}`);
    console.log('');

    // The measurement is only meaningful if it moved.
    expect(monoPull).toBeGreaterThan(mainPull);
    expect(monoFund).toBeGreaterThan(mainFund);
  });
});
