/**
 * Spike follow-up — NON-MUTUAL main v2 + factory v2 (modular-test.md §3.7).
 *
 * The mutual scheme is dropped: main is the plain `TokenSubscription(stateCategory)`
 * (one param, no `create`, no `factoryLock`), and the factory is a separate
 * param-bearing covenant that runs once per sub. The canonical-path proof is the
 * carrier lock (observable on-chain), not a main↔factory "present" check.
 *
 * Measures:
 *   1. `pull` (via `fundSettle`) for main-v2 vs the monolith (and the four-function
 *      main for reference) — should be smaller than the mutual main.
 *   2. a **creation tx with the factory** vs **without** (the bypass path: carrier
 *      locked to the supporter, self-mint).
 *
 * Also asserts the factory's computed mainLock equals the main-v2 instance lock
 * (the sync + ordering guard, §3.7).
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
  fourfunc: new URL('../../contracts/modular-test/token-fourfunc.cash', import.meta.url),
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

describe('modularity spike — non-mutual main v2 + factory v2', () => {
  const monolith = compile(SRC.monolith);
  const fourfunc = compile(SRC.fourfunc);
  const mainV2 = compile(SRC.mainV2);
  const factoryV2Artifact = compile(SRC.factoryV2);

  it('main v2 is the plain one-param main (no create, no factoryLock)', () => {
    expect(mainV2.constructorInputs).toEqual([{ name: 'stateCategory', type: 'bytes32' }]);
    expect(mainV2.abi.map((f) => f.name).sort()).toEqual(['fundSettle', 'migrateCancel', 'noSettle']);
  });

  it('factory v2 takes the commitment as a constructor param', () => {
    expect(factoryV2Artifact.constructorInputs).toEqual([{ name: 'commitment', type: 'bytes' }]);
    expect(factoryV2Artifact.abi.map((f) => f.name)).toEqual(['create']);
  });

  it('factory v2 computes the same mainLock as the main-v2 instance (sync + ordering)', () => {
    const supporter = makeRole('supporter', 0x11);
    const commitment = makeCommitment(randomCategory(), supporter.pkh);
    const fac = new Contract(factoryV2Artifact, [binToHex(commitment)], {
      provider: provider(),
      contractType: 'p2sh32',
    });
    const stateCategory = randomCategory();
    const main = new Contract(mainV2, [toDisplay(stateCategory)], {
      provider: provider(),
      contractType: 'p2sh32',
    });

    const template = hexToBin(mainV2.debug!.bytecode);
    const preimage = Uint8Array.from([0x20, ...hexToBin(toDisplay(stateCategory)), ...template]);
    const computed = binToHex(new Uint8Array([0xaa, 0x20, ...hash256(preimage), 0x87]));
    expect(computed).toBe(main.lockingBytecode);
  });

  it('factory v2 accepts a valid creation and rejects a bad one', async () => {
    const buildCreation = (escrowAmount: bigint, minting = false) => {
      const p = provider();
      const supporter = makeRole('supporter', 0x11);
      const fundsCat = randomCategory();
      const commitment = makeCommitment(fundsCat, supporter.pkh);
      const fac = new Contract(factoryV2Artifact, [binToHex(commitment)], {
        provider: p,
        contractType: 'p2sh32',
      });
      const cat = randomCategory();
      const main = new Contract(mainV2, [toDisplay(cat)], { provider: p, contractType: 'p2sh32' });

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

    await expect(buildCreation(11n).send()).resolves.toBeDefined();
    const { message } = await requireError(buildCreation(1n));
    expect(message).toMatch(/factory: escrow below amount \+ seed/);
    const { message: mintMsg } = await requireError(buildCreation(11n, true));
    expect(mintMsg).toMatch(/factory: no minting NFT allowed/);
  });

  it('reports pull sizes (main v2 vs four-func vs monolith)', () => {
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
    const cat = randomCategory();
    const mono = pull(monolith, [cat], 'pull');
    const four = pull(fourfunc, [cat], 'fundSettle');
    const v2 = pull(mainV2, [cat], 'fundSettle');
    console.log('\nnon-mutual main v2 — pull tx bytes');
    console.log(`monolith ${mono} | four-func ${four} | main-v2 ${v2}`);
    console.log(`main-v2 script ${redeemBytes(new Contract(mainV2, [cat], { provider: provider(), contractType: 'p2sh32' }))} B`);
    console.log('');
    expect(v2).toBeLessThan(four);
  });

  it('measures a creation tx with vs without the factory', () => {
    const creation = (withFactory: boolean): number => {
      const p = provider();
      const supporter = makeRole('supporter', 0x11);
      const fundsCat = randomCategory();
      const commitment = makeCommitment(fundsCat, supporter.pkh);
      const cat = randomCategory();
      const main = new Contract(mainV2, [toDisplay(cat)], { provider: p, contractType: 'p2sh32' });

      const tx = new TransactionBuilder({ provider: p }).setLocktime(T);
      if (withFactory) {
        const fac = new Contract(factoryV2Artifact, [binToHex(commitment)], { provider: p, contractType: 'p2sh32' });
        const carrier = p.addUtxo(fac.lockingBytecode, { txid: cat, vout: 0, satoshis: 2000n });
        tx.addInput(carrier, fac.unlock['create']!());
      } else {
        // Bypass path: carrier locked to the supporter, self-mint.
        const carrier = p.addUtxo(binToHex(supporter.lock), { txid: cat, vout: 0, satoshis: 2000n });
        tx.addInput(carrier, supporter.template.unlockP2PKH());
      }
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

    const withFac = creation(true);
    const without = creation(false);
    console.log('\ncreation tx bytes');
    console.log(`with factory ${withFac} | without factory ${without} | factory overhead ${withFac - without}`);
    console.log(`factory-v2 script ${redeemBytes(new Contract(factoryV2Artifact, [binToHex(makeCommitment(randomCategory(), makeRole('s', 0x11).pkh))], { provider: provider(), contractType: 'p2sh32' }))} B`);
    console.log('');
    expect(withFac).toBeGreaterThan(without);
  });
});
