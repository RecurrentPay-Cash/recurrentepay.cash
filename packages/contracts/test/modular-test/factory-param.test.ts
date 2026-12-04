/**
 * Spike follow-up — factory with the COMMITMENT AS A CONSTRUCTOR PARAM.
 *
 * Variant of `factory.test.ts`: the initial commitment is a *constructor* param
 * (`Factory(bytes commitment)`) instead of an unlock arg. It still works, and
 * there is no circularity, because the commitment does NOT contain `stateCategory`
 * (that is main's separate constructor param). So the carrier P can be locked to
 * `Factory(commitment)` before P.txid is known; the factory reads stateCategory
 * from its own input at spend time and computes mainLock.
 *
 * This test:
 *   1. proves the param-factory's computed mainLock equals the main instance lock;
 *   2. builds a real creation tx through it and VM-accepts it;
 *   3. rejects a bad creation (escrow below amount + seed; minting NFT);
 *   4. shows the factory address is per-commitment (factoryLock depends on it).
 */
import { compileFile } from 'cashc';
import { Contract, MockNetworkProvider, TransactionBuilder, type Artifact } from 'cashscript';
import { binToHex, hexToBin, hash160, hash256 } from '@bitauth/libauth';
import { MODE_B, encodeCommitment, makeRole, randomCategory } from './harness.js';
import { requireError } from '../helpers/expect.js';

const T = 1_764_000_000;
const DAY = 86_400;

const SRC = {
  mainFactory: new URL('../../contracts/modular-test/token-main-factory.cash', import.meta.url),
  factoryParam: new URL('../../contracts/modular-test/factory-param.cash', import.meta.url),
} as const;

const compile = (url: URL): Artifact => compileFile(url.pathname);
const provider = (): MockNetworkProvider => new MockNetworkProvider({ vmTarget: 'BCH_2026_05' });

const toDisplay = (hex: string): string => {
  const bin = hexToBin(hex);
  return binToHex(Uint8Array.from([...bin].reverse()));
};

/** A commitment with the given funds category. */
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

describe('modularity spike — factory with commitment as constructor param', () => {
  const mainFactory = compile(SRC.mainFactory);
  const factoryParamArtifact = compile(SRC.factoryParam);

  it('factory-param takes the commitment as its only constructor input', () => {
    expect(factoryParamArtifact.constructorInputs).toEqual([{ name: 'commitment', type: 'bytes' }]);
    expect(factoryParamArtifact.abi.map((f) => f.name)).toEqual(['create']);
  });

  it('factory computes the same mainLock as the main instance (template in sync)', () => {
    const supporter = makeRole('supporter', 0x11);
    const commitment = makeCommitment(randomCategory(), supporter.pkh);
    const fac = new Contract(factoryParamArtifact, [binToHex(commitment)], {
      provider: provider(),
      contractType: 'p2sh32',
    });
    const factoryLock = hash160(hexToBin(fac.bytecode));
    const stateCategory = randomCategory();
    const main = new Contract(mainFactory, [toDisplay(stateCategory), binToHex(factoryLock)], {
      provider: provider(),
      contractType: 'p2sh32',
    });

    // Mirror the factory's arithmetic exactly. The factory reads its input's
    // `outpointTransactionHash`, which the VM REVERSES — so it hashes the
    // display-order bytes of the registered txid.
    const template = hexToBin(mainFactory.debug!.bytecode);
    const preimage = Uint8Array.from([
      0x14,
      ...factoryLock,
      0x20,
      ...hexToBin(toDisplay(stateCategory)),
      ...template,
    ]);
    const computed = binToHex(new Uint8Array([0xaa, 0x20, ...hash256(preimage), 0x87]));
    expect(computed).toBe(main.lockingBytecode);
  });

  it('the factory address is per-commitment (factoryLock depends on it)', () => {
    const supporter = makeRole('supporter', 0x11);
    const a = new Contract(factoryParamArtifact, [binToHex(makeCommitment(randomCategory(), supporter.pkh))], {
      provider: provider(),
      contractType: 'p2sh32',
    });
    const b = new Contract(factoryParamArtifact, [binToHex(makeCommitment(randomCategory(), supporter.pkh))], {
      provider: provider(),
      contractType: 'p2sh32',
    });
    expect(hash160(hexToBin(a.bytecode))).not.toBe(hash160(hexToBin(b.bytecode)));
  });

  it('factory accepts a valid creation and rejects a bad one', async () => {
    const buildCreation = (escrowAmount: bigint, minting = false) => {
      const p = provider();
      const supporter = makeRole('supporter', 0x11);
      const fundsCat = randomCategory();
      const commitment = makeCommitment(fundsCat, supporter.pkh);
      // The commitment is known before the carrier, so the factory address is too.
      const fac = new Contract(factoryParamArtifact, [binToHex(commitment)], {
        provider: p,
        contractType: 'p2sh32',
      });
      const fl = hash160(hexToBin(fac.bytecode));
      const cat = randomCategory();
      const main = new Contract(mainFactory, [toDisplay(cat), binToHex(fl)], {
        provider: p,
        contractType: 'p2sh32',
      });

      const carrier = p.addUtxo(fac.lockingBytecode, { txid: cat, vout: 0, satoshis: 2000n });
      const tx = new TransactionBuilder({ provider: p }).setLocktime(T);
      // No unlock args — the commitment is a constructor param.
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
});
