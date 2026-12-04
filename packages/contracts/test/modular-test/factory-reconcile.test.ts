/**
 * Spike follow-up — display/internal ordering reconciliation.
 *
 * Proves that a sub created through the factory has EXACTLY the same address as
 * the harness's main instance, i.e. the factory's `stateCategory` (read from its
 * input's VM-reversed `outpointTransactionHash`) and main's `stateCategory`
 * constructor arg line up.
 *
 * The convention (both sides):
 *   * the carrier txid is registered as `P` (the provider's byte order);
 *   * the VM reports `outpointTransactionHash` REVERSED ⇒ the factory's
 *     `stateCategory = reverse(P)`;
 *   * main's constructor arg must be that same value ⇒ `reverse(P)`;
 *   * the state NFT is registered with category `P` (the VM reverses it back to
 *     `reverse(P)` for the `tokenCategory` comparison).
 *
 * So: `main(stateCategory = reverse(P), factoryLock)` and the factory agree.
 */
import { compileFile } from 'cashc';
import { Contract, MockNetworkProvider, TransactionBuilder, type Artifact } from 'cashscript';
import { binToHex, hexToBin, hash160 } from '@bitauth/libauth';
import { MODE_B, encodeCommitment, makeRole, promote, randomCategory, scenario } from './harness.js';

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

describe('modularity spike — factory/harness ordering reconciliation', () => {
  const mainFactory = compile(SRC.mainFactory);
  const factoryParamArtifact = compile(SRC.factoryParam);

  it('a factory-created sub address equals the harness main instance', async () => {
    const p = provider();
    const supporter = makeRole('supporter', 0x11);
    const fundsCat = randomCategory();
    const P = randomCategory(); // carrier txid, as the provider registers it
    const commitment = makeCommitment(fundsCat, supporter.pkh);

    const fac = new Contract(factoryParamArtifact, [binToHex(commitment)], {
      provider: p,
      contractType: 'p2sh32',
    });
    const factoryLock = hash160(hexToBin(fac.bytecode));

    // main as the factory implies it: constructor arg = reverse(P).
    const mainArg = toDisplay(P);
    const main = new Contract(mainFactory, [mainArg, binToHex(factoryLock)], {
      provider: p,
      contractType: 'p2sh32',
    });

    // --- build + send the creation tx through the factory ---
    const carrier = p.addUtxo(fac.lockingBytecode, { txid: P, vout: 0, satoshis: 2000n });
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
    // State NFT: category = P (the carrier txid), locked to main's address.
    tx.addOutput({
      to: hexToBin(main.lockingBytecode),
      amount: 2000n,
      token: { category: P, amount: 0n, nft: { capability: 'mutable', commitment: binToHex(commitment) } },
    });
    tx.addOutput({
      to: hexToBin(main.lockingBytecode),
      amount: 2000n,
      token: { category: toDisplay(fundsCat), amount: 11n },
    });
    tx.addBchChangeOutputIfNeeded({ to: supporter.lock, feeRate: 1 });
    await expect(tx.send()).resolves.toBeDefined();

    // The state output's lock IS main's address, and the harness agrees.
    const sub = scenario({
      mode: MODE_B,
      amount: 10n,
      period: DAY,
      escrow: 11n,
      creationTime: T,
      artifact: mainFactory,
      stateCategory: mainArg,
      constructorArgs: [mainArg, binToHex(factoryLock)],
    });
    expect(sub.contract.lockingBytecode).toBe(main.lockingBytecode);

    // And the harness can drive a pull on that exact sub (via `fundSettle`).
    sub.advance(DAY);
    const s = sub.settlement();
    const next = { ...sub.state, ...promote(s) };
    const pullTx = sub.base(() => sub.unlock()['fundSettle']!());
    pullTx.addOutput(sub.paymentOutput(sub.supportee, sub.fundsCategoryDisplay, s.paid));
    pullTx.addOutput(sub.paymentOutput(sub.service, sub.fundsCategoryDisplay, s.fee));
    pullTx.addOutput(sub.stateOutput(encodeCommitment(next)));
    pullTx.addOutput(sub.fundsOutput(sub.fundsCategoryDisplay, sub.escrowAfter(s)));
    await expect(sub.pay(pullTx, sub.service).send()).resolves.toBeDefined();
    const after = await sub.readCovenant();
    expect(after.state?.lastPeriodTime).toBe(T + DAY);
    expect(after.funds).toBe(1n); // 11 − 10 gross, seed survives
  });
});
