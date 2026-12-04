/**
 * Spike follow-up — mutual factory vs factory v2 (creation tx + pull).
 *
 * Compares the MUTUAL scheme (main carries `factoryLock` + `create`; factory
 * `factory-param.cash` embeds the mutual main's template) against the NON-MUTUAL
 * v2 scheme (plain one-param main; factory `factory-v2.cash` embeds main-v2's
 * template), for:
 *   * the creation tx (carrier locked to the factory, factory runs), and
 *   * the pull tx (via `fundSettle`).
 *
 * Both factories take the commitment as a constructor param, so the comparison is
 * apples-to-apples.
 */
import { compileFile } from 'cashc';
import { Contract, MockNetworkProvider, TransactionBuilder, type Artifact } from 'cashscript';
import { binToHex, hexToBin, hash160 } from '@bitauth/libauth';
import { MODE_B, encodeCommitment, makeRole, promote, randomCategory, scenario } from './harness.js';

const T = 1_764_000_000;
const DAY = 86_400;

const SRC = {
  mainMutual: new URL('../../contracts/modular-test/token-main-factory.cash', import.meta.url),
  factoryMutual: new URL('../../contracts/modular-test/factory-param.cash', import.meta.url),
  mainV2: new URL('../../contracts/modular-test/token-main-v2.cash', import.meta.url),
  factoryV2: new URL('../../contracts/modular-test/factory-v2.cash', import.meta.url),
} as const;

const compile = (url: URL): Artifact => compileFile(url.pathname);
const redeemBytes = (c: Contract): number => c.bytecode.length / 2;
const txBytes = (tx: { build(): string }): number => tx.build().length / 2;
const provider = (): MockNetworkProvider => new MockNetworkProvider({ vmTarget: 'BCH_2026_05' });

const toDisplay = (hex: string): string => {
  const bin = hexToBin(hex);
  return binToHex(Uint8Array.from([...bin].reverse()));
};

const makeCommitment = (fundsCat: string, supporterPkh: Uint8Array): Uint8Array =>
  encodeCommitment({
    supporterPkh,
    supporteePkh: supporterPkh,
    servicePkh: supporterPkh,
    amount: 10n,
    amountNext: 10n,
    period: DAY,
    periodNext: DAY,
    lastPeriodTime: T,
    mode: MODE_B,
    fundsCategory: hexToBin(fundsCat),
  });

/** Build a creation tx for a given (main artifact, factory artifact) pair. */
const creationBytes = (mainArtifact: Artifact, factoryArtifact: Artifact): number => {
  const p = provider();
  const supporter = makeRole('supporter', 0x11);
  const fundsCat = randomCategory();
  const commitment = makeCommitment(fundsCat, supporter.pkh);
  const fac = new Contract(factoryArtifact, [binToHex(commitment)], { provider: p, contractType: 'p2sh32' });
  const fl = hash160(hexToBin(fac.bytecode));
  const cat = randomCategory();
  const mainArgs =
    mainArtifact.constructorInputs.length === 2
      ? [toDisplay(cat), binToHex(fl)]
      : [toDisplay(cat)];
  const main = new Contract(mainArtifact, mainArgs, { provider: p, contractType: 'p2sh32' });

  const carrier = p.addUtxo(fac.lockingBytecode, { txid: cat, vout: 0, satoshis: 2000n });
  const tx = new TransactionBuilder({ provider: p }).setLocktime(T);
  tx.addInput(carrier, fac.unlock['create']!());
  tx.addInput(
    p.addUtxo(binToHex(supporter.lock), { txid: randomCategory(), vout: 0, satoshis: 1_000_000n }),
    supporter.template.unlockP2PKH(),
  );
  tx.addInput(
    p.addUtxo(binToHex(supporter.lock), {
      txid: randomCategory(),
      vout: 0,
      satoshis: 2000n,
      token: { category: toDisplay(fundsCat), amount: 11n },
    }),
    supporter.template.unlockP2PKH(),
  );
  tx.addOutput({
    to: hexToBin(main.lockingBytecode),
    amount: 2000n,
    token: { category: cat, amount: 0n, nft: { capability: 'mutable', commitment: binToHex(commitment) } },
  });
  tx.addOutput({
    to: hexToBin(main.lockingBytecode),
    amount: 2000n,
    token: { category: toDisplay(fundsCat), amount: 11n },
  });
  tx.addBchChangeOutputIfNeeded({ to: supporter.lock, feeRate: 1 });
  return txBytes(tx);
};

const pullBytes = (mainArtifact: Artifact, args: unknown[]): number => {
  const sub = scenario({ mode: MODE_B, amount: 10n, period: DAY, escrow: 101n, creationTime: T, artifact: mainArtifact, constructorArgs: args });
  sub.advance(DAY);
  const s = sub.settlement();
  const next = { ...sub.state, ...promote(s) };
  const tx = sub.base(() => sub.unlock()['fundSettle']!());
  tx.addOutput(sub.paymentOutput(sub.supportee, sub.fundsCategoryDisplay, s.paid));
  tx.addOutput(sub.paymentOutput(sub.service, sub.fundsCategoryDisplay, s.fee));
  tx.addOutput(sub.stateOutput(encodeCommitment(next)));
  tx.addOutput(sub.fundsOutput(sub.fundsCategoryDisplay, sub.escrowAfter(s)));
  return txBytes(sub.pay(tx, sub.service));
};

describe('modularity spike — mutual factory vs factory v2', () => {
  const mainMutual = compile(SRC.mainMutual);
  const factoryMutual = compile(SRC.factoryMutual);
  const mainV2 = compile(SRC.mainV2);
  const factoryV2 = compile(SRC.factoryV2);

  it('reports creation + pull for mutual vs v2', () => {
    const cat = randomCategory();
    const fl = hash160(hexToBin(new Contract(factoryMutual, [binToHex(makeCommitment(randomCategory(), makeRole('s', 0x11).pkh))], { provider: provider(), contractType: 'p2sh32' }).bytecode));

    const creationMutual = creationBytes(mainMutual, factoryMutual);
    const creationV2 = creationBytes(mainV2, factoryV2);
    const pullMutual = pullBytes(mainMutual, [cat, binToHex(fl)]);
    const pullV2 = pullBytes(mainV2, [cat]);

    console.log('\nmutual vs v2 — tx bytes');
    console.log('tx        | mutual | v2   | delta (v2 - mutual)');
    console.log(`creation  | ${String(creationMutual).padStart(6)} | ${String(creationV2).padStart(4)} | ${creationV2 - creationMutual}`);
    console.log(`pull      | ${String(pullMutual).padStart(6)} | ${String(pullV2).padStart(4)} | ${pullV2 - pullMutual}`);
    console.log(
      `factory   | ${String(redeemBytes(new Contract(factoryMutual, [binToHex(makeCommitment(randomCategory(), makeRole('s', 0x11).pkh))], { provider: provider(), contractType: 'p2sh32' }))).padStart(6)} | ${String(redeemBytes(new Contract(factoryV2, [binToHex(makeCommitment(randomCategory(), makeRole('s', 0x11).pkh))], { provider: provider(), contractType: 'p2sh32' }))).padStart(4)} |`,
    );
    console.log(
      `main      | ${String(redeemBytes(new Contract(mainMutual, [cat, binToHex(fl)], { provider: provider(), contractType: 'p2sh32' }))).padStart(6)} | ${String(redeemBytes(new Contract(mainV2, [cat], { provider: provider(), contractType: 'p2sh32' }))).padStart(4)} |`,
    );
    console.log('');

    // v2 is smaller on both the creation and the pull.
    expect(creationV2).toBeLessThan(creationMutual);
    expect(pullV2).toBeLessThan(pullMutual);
  });
});
