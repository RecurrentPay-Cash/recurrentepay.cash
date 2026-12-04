/**
 * Spike follow-up — "fundSettle combo".
 *
 * modular-test.md §3.1 proposes a single main function `fundSettle` that serves
 * both `pull` and `fund` (settle always runs; the escrow is recreated with
 * everything in minus what settle paid). The fast-path spike shipped `pull` and
 * `fund` as two separate functions. This test answers: does merging them into
 * one `fundSettle` make a pull/fund tx bigger or smaller?
 *
 * It compiles three contracts from source — the monolith, the two-function main,
 * and the one-function fundSettle variant — and measures the serialized pull and
 * fund tx sizes plus the redeem-script (bytecode) size of each.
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

const MONOLITH_SRC = new URL('../../contracts/token-subscription.cash', import.meta.url);
const MAIN_SRC = new URL('../../contracts/modular-test/token-main.cash', import.meta.url);
const FUNDSETTLE_SRC = new URL('../../contracts/modular-test/token-fundsettle.cash', import.meta.url);

const compile = (url: URL): Artifact => compileFile(url.pathname);
const redeemBytes = (c: Contract): number => c.bytecode.length / 2;
const txBytes = (tx: { build(): string }): number => tx.build().length / 2;

const base = (artifact: Artifact): Scenario =>
  scenario({ mode: MODE_B, amount: 10n, period: DAY, escrow: 101n, creationTime: T, artifact });

/** A pull-shaped tx: settle pays (gross > 0), then state + funds. */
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

/** A fund-shaped tx: no settle (gross = 0), state + funds with the top-up. */
const fundBytes = (artifact: Artifact, fn: string): number => {
  const sub = base(artifact);
  const funding = sub.tokenInput(sub.supporter, sub.fundsCategoryDisplay, 30n);
  const tx = sub.base(() => sub.unlock()[fn]!());
  tx.addInput(funding, sub.supporter.template.unlockP2PKH());
  tx.addOutput(sub.stateOutput(encodeCommitment(sub.state)));
  tx.addOutput(sub.fundsOutput(sub.fundsCategoryDisplay, sub.currentEscrow + 30n));
  return txBytes(sub.pay(tx, sub.supporter));
};

describe('modularity spike — fundSettle combo (pull + fund merged)', () => {
  const monolith = compile(MONOLITH_SRC);
  const main = compile(MAIN_SRC);
  const fundSettle = compile(FUNDSETTLE_SRC);

  const resolve = (artifact: Artifact): Contract =>
    new Contract(artifact, [randomCategory()], {
      provider: new MockNetworkProvider({ vmTarget: 'BCH_2026_05' }),
      contractType: 'p2sh32',
    });
  const monoBc = redeemBytes(resolve(monolith));
  const mainBc = redeemBytes(resolve(main));
  const fsBc = redeemBytes(resolve(fundSettle));

  it('fundSettle exposes exactly one function', () => {
    expect(fundSettle.abi.map((f) => f.name)).toEqual(['fundSettle']);
  });

  it('fundSettle is VM-accepted for both a pull and a fund', async () => {
    const pullSub = base(fundSettle);
    pullSub.advance(DAY);
    const s = pullSub.settlement();
    const next = { ...pullSub.state, ...promote(s) };
    const tx = pullSub.base(() => pullSub.unlock()['fundSettle']!());
    tx.addOutput(pullSub.paymentOutput(pullSub.supportee, pullSub.fundsCategoryDisplay, s.paid));
    tx.addOutput(pullSub.paymentOutput(pullSub.service, pullSub.fundsCategoryDisplay, s.fee));
    tx.addOutput(pullSub.stateOutput(encodeCommitment(next)));
    tx.addOutput(pullSub.fundsOutput(pullSub.fundsCategoryDisplay, pullSub.escrowAfter(s)));
    await expect(pullSub.pay(tx, pullSub.service).send()).resolves.toBeDefined();

    const fundSub = base(fundSettle);
    const funding = fundSub.tokenInput(fundSub.supporter, fundSub.fundsCategoryDisplay, 30n);
    const ftx = fundSub.base(() => fundSub.unlock()['fundSettle']!());
    ftx.addInput(funding, fundSub.supporter.template.unlockP2PKH());
    ftx.addOutput(fundSub.stateOutput(encodeCommitment(fundSub.state)));
    ftx.addOutput(fundSub.fundsOutput(fundSub.fundsCategoryDisplay, fundSub.currentEscrow + 30n));
    await expect(fundSub.pay(ftx, fundSub.supporter).send()).resolves.toBeDefined();
  });

  it('reports the pull/fund sizes for monolith, main (pull+fund), fundSettle', () => {
    const rows = [
      {
        fn: 'pull',
        mono: pullBytes(monolith, 'pull'),
        main: pullBytes(main, 'pull'),
        fs: pullBytes(fundSettle, 'fundSettle'),
      },
      {
        fn: 'fund',
        mono: fundBytes(monolith, 'fund'),
        main: fundBytes(main, 'fund'),
        fs: fundBytes(fundSettle, 'fundSettle'),
      },
    ];
    console.log('\nfundSettle combo — tx bytes');
    console.log('fn   | monolith | main(pull+fund) | fundSettle | main->fs delta');
    for (const r of rows) {
      console.log(
        `${r.fn.padEnd(4)} | ${String(r.mono).padStart(8)} | ${String(r.main).padStart(15)} | ${String(r.fs).padStart(10)} | ${r.fs - r.main}`,
      );
    }
    console.log(
      `bc   | ${String(monoBc).padStart(8)} | ${String(mainBc).padStart(15)} | ${String(fsBc).padStart(10)} | ${fsBc - mainBc}`,
    );
    console.log('');
  });
});
