/**
 * Spike follow-up — factory + factory-aware main (modular-test.md §3.7).
 *
 * The carrier P's output 0 is locked to a param-free FACTORY. The factory embeds
 * main's template and computes `mainLock` at runtime (no circularity): it reads
 * `stateCategory` from its own input, computes `factoryLock = hash160(its own
 * bytecode)`, and rebuilds the sub address from the embedded template. Main takes
 * `factoryLock` as a second constructor arg and its `create` checks the carrier is
 * at a FIXED input 0 and factory-locked.
 *
 * This test:
 *   1. proves the factory's computed mainLock equals the main instance's lock
 *      (i.e. the embedded template is in sync);
 *   2. builds a real creation tx through the factory and VM-accepts it;
 *   3. rejects a bad creation (escrow below amount + seed; minting NFT);
 *   4. measures the pull/fund tx sizes for the factory-aware main vs the monolith.
 */
import { compileFile } from 'cashc';
import { Contract, MockNetworkProvider, TransactionBuilder, type Artifact } from 'cashscript';
import { binToHex, hexToBin, hash160, hash256 } from '@bitauth/libauth';
import {
  MODE_B,
  encodeCommitment,
  makeRole,
  promote,
  randomCategory,
  scenario,
} from './harness.js';
import { requireError } from '../helpers/expect.js';

const T = 1_764_000_000;
const DAY = 86_400;

const SRC = {
  monolith: new URL('../../contracts/token-subscription.cash', import.meta.url),
  mainFactory: new URL('../../contracts/modular-test/token-main-factory.cash', import.meta.url),
  factory: new URL('../../contracts/modular-test/factory.cash', import.meta.url),
} as const;

const compile = (url: URL): Artifact => compileFile(url.pathname);
const redeemBytes = (c: Contract): number => c.bytecode.length / 2;
const txBytes = (tx: { build(): string }): number => tx.build().length / 2;

const provider = (): MockNetworkProvider => new MockNetworkProvider({ vmTarget: 'BCH_2026_05' });

describe('modularity spike — factory + factory-aware main', () => {
  const monolith = compile(SRC.monolith);
  const mainFactory = compile(SRC.mainFactory);
  const factoryArtifact = compile(SRC.factory);

  // Param-free factory: its own bytecode is the template; factoryLock = hash160(it).
  const factory = new Contract(factoryArtifact, [], {
    provider: provider(),
    contractType: 'p2sh32',
  });
  const factoryLock = hash160(hexToBin(factory.bytecode));

  const stateCategory = randomCategory();
  const mainContract = new Contract(mainFactory, [stateCategory, binToHex(factoryLock)], {
    provider: provider(),
    contractType: 'p2sh32',
  });

  it('factory computes the same mainLock as the main instance (template in sync)', () => {
    // Mirror the factory's arithmetic exactly: P2SH32(hash256(push20(fl) ‖ push32(cat) ‖ template)).
    const template = hexToBin(mainFactory.debug!.bytecode);
    const preimage = Uint8Array.from([
      0x14,
      ...factoryLock,
      0x20,
      ...hexToBin(stateCategory),
      ...template,
    ]);
    const computed = binToHex(new Uint8Array([0xaa, 0x20, ...hash256(preimage), 0x87]));
    expect(computed).toBe(mainContract.lockingBytecode);
  });

  it('main factory-aware contract exposes the four entry points', () => {
    expect(mainFactory.abi.map((f) => f.name).sort()).toEqual([
      'create',
      'fundSettle',
      'migrateCancel',
      'noSettle',
    ]);
    expect(mainFactory.constructorInputs).toEqual([
      { name: 'stateCategory', type: 'bytes32' },
      { name: 'factoryLock', type: 'bytes20' },
    ]);
  });

  it('factory accepts a valid creation and rejects a bad one', async () => {
    const buildCreation = (escrowAmount: bigint, minting = false) => {
      const p = provider();
      const fac = new Contract(factoryArtifact, [], { provider: p, contractType: 'p2sh32' });
      const fl = hash160(hexToBin(fac.bytecode));
      const cat = randomCategory();
      const main = new Contract(mainFactory, [toDisplay(cat), binToHex(fl)], {
        provider: p,
        contractType: 'p2sh32',
      });
      const fundsCat = randomCategory();
      const supporter = makeRole('supporter', 0x11);
      const commitment = encodeCommitment({
        supporterPkh: supporter.pkh,
        supporteePkh: supporter.pkh,
        servicePkh: supporter.pkh,
        amount: 10n,
        amountNext: 10n,
        period: DAY,
        periodNext: DAY,
        lastPeriodTime: T,
        mode: MODE_B,
        fundsCategory: hexToBin(fundsCat),
      });
      // Carrier (P, 0) locked to the factory; its txid IS the state category.
      const carrier = p.addUtxo(fac.lockingBytecode, {
        txid: cat,
        vout: 0,
        satoshis: 2000n,
      });
      const tx = new TransactionBuilder({ provider: p }).setLocktime(T);
      tx.addInput(carrier, fac.unlock['create']!(binToHex(commitment)));
      tx.addInput(p.addUtxo(binToHex(supporter.lock), { txid: randomCategory(), vout: 0, satoshis: 1_000_000n }), supporter.template.unlockP2PKH());
      // The escrow tokens come from a real funds-category input (not minted).
      tx.addInput(
        p.addUtxo(binToHex(supporter.lock), {
          txid: randomCategory(),
          vout: 0,
          satoshis: 2000n,
          token: { category: toDisplay(fundsCat), amount: escrowAmount },
        }),
        supporter.template.unlockP2PKH(),
      );
      tx.addOutput({
        to: hexToBin(main.lockingBytecode),
        amount: 2000n,
        token: { category: cat, amount: 0n, nft: { capability: 'mutable', commitment: binToHex(commitment) } },
      });
      if (minting) {
        tx.addOutput({
          to: hexToBin(main.lockingBytecode),
          amount: 2000n,
          token: { category: cat, amount: 0n, nft: { capability: 'minting', commitment: '' } },
        });
      }
      tx.addOutput({
        to: hexToBin(main.lockingBytecode),
        amount: 2000n,
        token: { category: toDisplay(fundsCat), amount: escrowAmount },
      });
      tx.addBchChangeOutputIfNeeded({ to: supporter.lock, feeRate: 1 });
      return tx;
    };

    // Valid creation: escrow = amount + seed = 11.
    await expect(buildCreation(11n).send()).resolves.toBeDefined();

    // Underfunded escrow (only the seed) is rejected.
    const { message } = await requireError(buildCreation(1n));
    expect(message).toMatch(/factory: escrow below amount \+ seed/);

    // A minting NFT of the category is rejected.
    const { message: mintMsg } = await requireError(buildCreation(11n, true));
    expect(mintMsg).toMatch(/factory: no minting NFT allowed/);
  });

  it('reports pull/fund sizes for the factory-aware main vs the monolith', () => {
    const pull = (artifact: Artifact, args: unknown[], fn: string): number => {
      const sub = scenario({ mode: MODE_B, amount: 10n, period: DAY, escrow: 101n, creationTime: T, artifact, constructorArgs: args });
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
    const fund = (artifact: Artifact, args: unknown[], fn: string): number => {
      const sub = scenario({ mode: MODE_B, amount: 10n, period: DAY, escrow: 101n, creationTime: T, artifact, constructorArgs: args });
      const funding = sub.tokenInput(sub.supporter, sub.fundsCategoryDisplay, 30n);
      const tx = sub.base(() => sub.unlock()[fn]!());
      tx.addInput(funding, sub.supporter.template.unlockP2PKH());
      tx.addOutput(sub.stateOutput(encodeCommitment(sub.state)));
      tx.addOutput(sub.fundsOutput(sub.fundsCategoryDisplay, sub.currentEscrow + 30n));
      return txBytes(sub.pay(tx, sub.supporter));
    };

    const args = [stateCategory, binToHex(factoryLock)];
    const rows = [
      { fn: 'pull', mono: pull(monolith, [stateCategory], 'pull'), main: pull(mainFactory, args, 'fundSettle') },
      { fn: 'fund', mono: fund(monolith, [stateCategory], 'fund'), main: fund(mainFactory, args, 'fundSettle') },
    ];
    console.log('\nfactory-aware main — tx bytes');
    console.log('fn   | monolith | main+factory | delta');
    for (const r of rows) {
      console.log(`${r.fn.padEnd(4)} | ${String(r.mono).padStart(8)} | ${String(r.main).padStart(12)} | ${r.main - r.mono}`);
    }
    console.log(
      `bc   | ${String(redeemBytes(new Contract(monolith, [stateCategory], { provider: provider(), contractType: 'p2sh32' }))).padStart(8)} | ${String(redeemBytes(mainContract)).padStart(12)} |`,
    );
    console.log('');
  });
});

/** Display-order category (the form the VM introspects and the provider stores). */
function toDisplay(hex: string): string {
  const bin = hexToBin(hex);
  return binToHex(Uint8Array.from([...bin].reverse()));
}
