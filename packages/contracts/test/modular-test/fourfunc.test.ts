/**
 * Spike follow-up — four-function main (modular-test.md §3.1).
 *
 * Compares the pull/fund tx sizes across four contracts compiled from source:
 *   - monolith                (token-subscription.cash)
 *   - two-function main       (token-main.cash: pull + fund)
 *   - one-function fundSettle (token-fundsettle.cash)
 *   - four-function main      (token-fourfunc.cash: fundSettle + noSettle +
 *                              migrateCancel + create)
 *
 * The pull/fund txs are built via `fundSettle` in the fundSettle/fourfunc
 * contracts (a pull is a fundSettle with gross > 0; a fund is a fundSettle with
 * gross = 0). Key point: in P2SH the whole contract is the redeem script, so
 * adding functions makes every spend bigger.
 */
import { compileFile } from 'cashc';
import { Contract, MockNetworkProvider, type Artifact } from 'cashscript';
import {
  MODE_B,
  encodeCommitment,
  promote,
  randomCategory,
  scenario,
  type Scenario,
} from './harness.js';

const T = 1_764_000_000;
const DAY = 86_400;

const SRC = {
  monolith: new URL('../../contracts/token-subscription.cash', import.meta.url),
  main: new URL('../../contracts/modular-test/token-main.cash', import.meta.url),
  fundSettle: new URL('../../contracts/modular-test/token-fundsettle.cash', import.meta.url),
  fourfunc: new URL('../../contracts/modular-test/token-fourfunc.cash', import.meta.url),
} as const;

const compile = (url: URL): Artifact => compileFile(url.pathname);
const redeemBytes = (c: Contract): number => c.bytecode.length / 2;
const txBytes = (tx: { build(): string }): number => tx.build().length / 2;

const base = (artifact: Artifact): Scenario =>
  scenario({ mode: MODE_B, amount: 10n, period: DAY, escrow: 101n, creationTime: T, artifact });

const pullBytes = (artifact: Artifact, fn: string): number => {
  const sub = base(artifact);
  sub.advance(DAY);
  const s = sub.settlement();
  const next = { ...sub.state, ...promote(s) };
  const tx = sub.base(() => sub.unlock()[fn]!());
  tx.addOutput(sub.paymentOutput(sub.supportee, sub.fundsCategoryDisplay, s.paid));
  tx.addOutput(sub.paymentOutput(sub.service, sub.fundsCategoryDisplay, s.fee));
  tx.addOutput(sub.stateOutput(encodeCommitment(next)));
  tx.addOutput(sub.fundsOutput(sub.fundsCategoryDisplay, sub.escrowAfter(s)));
  return txBytes(sub.pay(tx, sub.service));
};

const fundBytes = (artifact: Artifact, fn: string): number => {
  const sub = base(artifact);
  const funding = sub.tokenInput(sub.supporter, sub.fundsCategoryDisplay, 30n);
  const tx = sub.base(() => sub.unlock()[fn]!());
  tx.addInput(funding, sub.supporter.template.unlockP2PKH());
  tx.addOutput(sub.stateOutput(encodeCommitment(sub.state)));
  tx.addOutput(sub.fundsOutput(sub.fundsCategoryDisplay, sub.currentEscrow + 30n));
  return txBytes(sub.pay(tx, sub.supporter));
};

describe('modularity spike — four-function main', () => {
  const monolith = compile(SRC.monolith);
  const main = compile(SRC.main);
  const fundSettle = compile(SRC.fundSettle);
  const fourfunc = compile(SRC.fourfunc);

  const resolve = (artifact: Artifact): Contract =>
    new Contract(artifact, [randomCategory()], {
      provider: new MockNetworkProvider({ vmTarget: 'BCH_2026_05' }),
      contractType: 'p2sh32',
    });
  const bc = {
    monolith: redeemBytes(resolve(monolith)),
    main: redeemBytes(resolve(main)),
    fundSettle: redeemBytes(resolve(fundSettle)),
    fourfunc: redeemBytes(resolve(fourfunc)),
  };

  it('four-function main exposes the four entry points', () => {
    expect(fourfunc.abi.map((f) => f.name).sort()).toEqual([
      'create',
      'fundSettle',
      'migrateCancel',
      'noSettle',
    ]);
  });

  it('four-function main is VM-accepted for a pull and a fund (via fundSettle)', async () => {
    const pullSub = base(fourfunc);
    pullSub.advance(DAY);
    const s = pullSub.settlement();
    const next = { ...pullSub.state, ...promote(s) };
    const tx = pullSub.base(() => pullSub.unlock()['fundSettle']!());
    tx.addOutput(pullSub.paymentOutput(pullSub.supportee, pullSub.fundsCategoryDisplay, s.paid));
    tx.addOutput(pullSub.paymentOutput(pullSub.service, pullSub.fundsCategoryDisplay, s.fee));
    tx.addOutput(pullSub.stateOutput(encodeCommitment(next)));
    tx.addOutput(pullSub.fundsOutput(pullSub.fundsCategoryDisplay, pullSub.escrowAfter(s)));
    await expect(pullSub.pay(tx, pullSub.service).send()).resolves.toBeDefined();

    const fundSub = base(fourfunc);
    const funding = fundSub.tokenInput(fundSub.supporter, fundSub.fundsCategoryDisplay, 30n);
    const ftx = fundSub.base(() => fundSub.unlock()['fundSettle']!());
    ftx.addInput(funding, fundSub.supporter.template.unlockP2PKH());
    ftx.addOutput(fundSub.stateOutput(encodeCommitment(fundSub.state)));
    ftx.addOutput(fundSub.fundsOutput(fundSub.fundsCategoryDisplay, fundSub.currentEscrow + 30n));
    await expect(fundSub.pay(ftx, fundSub.supporter).send()).resolves.toBeDefined();
  });

  it('reports pull/fund sizes across all four contracts', () => {
    const pull = {
      monolith: pullBytes(monolith, 'pull'),
      main: pullBytes(main, 'pull'),
      fundSettle: pullBytes(fundSettle, 'fundSettle'),
      fourfunc: pullBytes(fourfunc, 'fundSettle'),
    };
    const fund = {
      monolith: fundBytes(monolith, 'fund'),
      main: fundBytes(main, 'fund'),
      fundSettle: fundBytes(fundSettle, 'fundSettle'),
      fourfunc: fundBytes(fourfunc, 'fundSettle'),
    };
    console.log('\nfour-function main — tx bytes');
    console.log('fn   | monolith | main(2fn) | fundSettle(1fn) | fourfunc | 4fn - 1fn');
    for (const [fn, r] of [['pull', pull], ['fund', fund]] as const) {
      console.log(
        `${fn.padEnd(4)} | ${String(r.monolith).padStart(8)} | ${String(r.main).padStart(9)} | ${String(r.fundSettle).padStart(15)} | ${String(r.fourfunc).padStart(8)} | ${r.fourfunc - r.fundSettle}`,
      );
    }
    console.log(
      `bc   | ${String(bc.monolith).padStart(8)} | ${String(bc.main).padStart(9)} | ${String(bc.fundSettle).padStart(15)} | ${String(bc.fourfunc).padStart(8)} | ${bc.fourfunc - bc.fundSettle}`,
    );
    console.log('');
  });
});
