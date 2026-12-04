/**
 * Spike follow-up — aux contracts (modular-test.md §3.2).
 *
 * Compiles the three param-free aux contracts, asserts their ABI shapes, reports
 * their redeem-script sizes, and VM-accepts a minimal-cancel-shaped tx (settle-aux
 * burned, requiring the migrateCancel-aux present).
 */
import { compileFile } from 'cashc';
import { Contract, MockNetworkProvider, TransactionBuilder, type Artifact } from 'cashscript';
import { binToHex, hexToBin } from '@bitauth/libauth';
import { makeRole, randomCategory } from './harness.js';

const SRC = {
  settle: new URL('../../contracts/modular-test/settle-aux.cash', import.meta.url),
  noSettle: new URL('../../contracts/modular-test/no-settle-aux.cash', import.meta.url),
  migrateCancel: new URL('../../contracts/modular-test/migrateCancel-aux.cash', import.meta.url),
} as const;

const compile = (url: URL): Artifact => compileFile(url.pathname);
const redeemBytes = (c: Contract): number => c.bytecode.length / 2;
const provider = (): MockNetworkProvider => new MockNetworkProvider({ vmTarget: 'BCH_2026_05' });
const toDisplay = (hex: string): string => {
  const bin = hexToBin(hex);
  return binToHex(Uint8Array.from([...bin].reverse()));
};

describe('modularity spike — aux contracts', () => {
  const settle = compile(SRC.settle);
  const noSettle = compile(SRC.noSettle);
  const migrateCancel = compile(SRC.migrateCancel);

  it('aux contracts are param-free with the expected entry points', () => {
    expect(settle.constructorInputs).toEqual([]);
    expect(settle.abi.map((f) => f.name).sort()).toEqual(['cancel', 'withdraw']);
    expect(noSettle.constructorInputs).toEqual([]);
    expect(noSettle.abi.map((f) => f.name).sort()).toEqual([
      'cancel',
      'modify',
      'reactivate',
      'scheduleCancel',
      'setPkh',
      'unscheduleCancel',
    ]);
    expect(migrateCancel.constructorInputs).toEqual([]);
    expect(migrateCancel.abi.map((f) => f.name).sort()).toEqual(['cancel', 'migrate']);
  });

  it('reports aux redeem-script sizes', () => {
    const sizes = {
      'settle-aux': redeemBytes(new Contract(settle, [], { provider: provider(), contractType: 'p2sh32' })),
      'no-settle-aux': redeemBytes(new Contract(noSettle, [], { provider: provider(), contractType: 'p2sh32' })),
      'migrateCancel-aux': redeemBytes(new Contract(migrateCancel, [], { provider: provider(), contractType: 'p2sh32' })),
    };
    console.log('\naux redeem-script sizes (B):', JSON.stringify(sizes));
    console.log('');
    expect(sizes['settle-aux']).toBeGreaterThan(0);
  });

  it('VM-accepts a minimal cancel: settle-aux burned with migrateCancel-aux present', async () => {
    const p = provider();
    const stateCategory = randomCategory();
    const settleC = new Contract(settle, [], { provider: p, contractType: 'p2sh32' });
    const noSettleC = new Contract(noSettle, [], { provider: p, contractType: 'p2sh32' });
    const mcC = new Contract(migrateCancel, [], { provider: p, contractType: 'p2sh32' });
    const lock = hexToBin(settleC.lockingBytecode);
    const mcLock = hexToBin(mcC.lockingBytecode);

    // All three aux NFTs (category + id): settle-aux 1, no-settle-aux 2, migrateCancel-aux 3.
    const settleUtxo = p.addUtxo(settleC.lockingBytecode, {
      txid: randomCategory(),
      vout: 0,
      satoshis: 2000n,
      token: { category: toDisplay(stateCategory), amount: 0n, nft: { capability: 'none', commitment: '01' } },
    });
    const noSettleUtxo = p.addUtxo(noSettleC.lockingBytecode, {
      txid: randomCategory(),
      vout: 0,
      satoshis: 2000n,
      token: { category: toDisplay(stateCategory), amount: 0n, nft: { capability: 'none', commitment: '02' } },
    });
    const mcUtxo = p.addUtxo(mcC.lockingBytecode, {
      txid: randomCategory(),
      vout: 0,
      satoshis: 2000n,
      token: { category: toDisplay(stateCategory), amount: 0n, nft: { capability: 'none', commitment: '03' } },
    });

    const tx = new TransactionBuilder({ provider: p }).setLocktime(1_764_000_000);
    // A main input must be present: the mutable state NFT (category + 0x01).
    const signer = makeRole('signer', 0x44);
    const mainUtxo = p.addUtxo(binToHex(signer.lock), {
      txid: randomCategory(),
      vout: 0,
      satoshis: 2000n,
      token: { category: toDisplay(stateCategory), amount: 0n, nft: { capability: 'mutable', commitment: '' } },
    });
    tx.addInput(mainUtxo, signer.template.unlockP2PKH());
    tx.addInput(settleUtxo, settleC.unlock['cancel']!());
    tx.addInput(noSettleUtxo, noSettleC.unlock['cancel']!());
    const signerHex = binToHex(signer.pkh);
    tx.addInput(mcUtxo, mcC.unlock['cancel']!(signerHex, signerHex, signerHex));
    // Burn the aux NFTs: no output carries the category.
    tx.addOutput({ to: lock, amount: 1500n });
    tx.addOutput({ to: mcLock, amount: 1500n });
    tx.addBchChangeOutputIfNeeded({ to: lock, feeRate: 1 });
    await expect(tx.send()).resolves.toBeDefined();
  });
});
