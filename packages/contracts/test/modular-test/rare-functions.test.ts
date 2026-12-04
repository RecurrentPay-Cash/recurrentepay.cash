/**
 * Spike follow-up — the six rare functions, monolith vs modular
 * (modular-test.md §3.1, §3.2, §3.5, §4).
 *
 * For each of `cancel`, `modify`, `setPkh`, `withdraw`, `reactivate`, `migrate`
 * this test:
 *   1. builds the MONOLITH tx (canonical harness layout) and VM-accepts it;
 *   2. builds the MODULAR tx (`token-main-v3.cash` + the aux contracts) and
 *      VM-accepts it;
 *   3. records both serialized sizes (`tx.build().length / 2`) and the delta.
 *
 * The modular mapping (brief §4):
 *   modify      → main.noSettle      + no-settle-aux.modify
 *   setPkh      → main.noSettle      + no-settle-aux.setPkh
 *   reactivate  → main.noSettle      + no-settle-aux.reactivate
 *   withdraw    → main.fundSettle    + settle-aux.withdraw
 *   migrate     → main.migrateCancel + migrateCancel-aux.migrate (only aux)
 *   cancel      → main.migrateCancel + all 3 auxs (burned)
 *
 * Contracts are compiled from source at test time (`cashc.compileFile`), so the
 * numbers cannot drift from the `.cash` files.
 */
import { compileFile } from 'cashc';
import { Contract, MockNetworkProvider, TransactionBuilder, type Artifact, type Output } from 'cashscript';
import { binToHex, hexToBin } from '@bitauth/libauth';
import {
  MODE_B,
  SEED,
  encodeCommitment,
  makeRole,
  perPeriodFee,
  promote,
  randomCategory,
  scenario,
  type Role,
  type Scenario,
} from './harness.js';

const T = 1_764_000_000;
const DAY = 86_400;

import { requireError } from '../helpers/expect.js';

const SRC = {
  monolith: new URL('../../contracts/token-subscription.cash', import.meta.url),
  mainV3: new URL('../../contracts/modular-test/token-main-v3.cash', import.meta.url),
  settleAux: new URL('../../contracts/modular-test/settle-aux.cash', import.meta.url),
  noSettleAux: new URL('../../contracts/modular-test/no-settle-aux.cash', import.meta.url),
  migrateCancelAux: new URL('../../contracts/modular-test/migrateCancel-aux.cash', import.meta.url),
  factoryV3: new URL('../../contracts/modular-test/factory-v3.cash', import.meta.url),
} as const;

const compile = (url: URL): Artifact => compileFile(url.pathname);
const redeemBytes = (c: Contract): number => c.bytecode.length / 2;
const txBytes = (tx: { build(): string }): number => tx.build().length / 2;
const provider = (): MockNetworkProvider => new MockNetworkProvider({ vmTarget: 'BCH_2026_05' });

const toDisplay = (hex: string): string => {
  const bin = hexToBin(hex);
  return binToHex(Uint8Array.from([...bin].reverse()));
};

// ---------------------------------------------------------------------------
// Modular scenario: main-v3 + the three aux UTXOs
// ---------------------------------------------------------------------------

/** The three aux contracts (param-free), each with a fixed address. */
interface Auxes {
  settle: Contract;
  noSettle: Contract;
  migrateCancel: Contract;
}

/** A modular subscription: the main-v3 scenario plus the three aux contracts. */
interface ModularSub {
  sub: Scenario;
  auxes: Auxes;
}

const buildAuxes = (p: MockNetworkProvider): Auxes => ({
  settle: new Contract(compile(SRC.settleAux), [], { provider: p, contractType: 'p2sh32' }),
  noSettle: new Contract(compile(SRC.noSettleAux), [], { provider: p, contractType: 'p2sh32' }),
  migrateCancel: new Contract(compile(SRC.migrateCancelAux), [], { provider: p, contractType: 'p2sh32' }),
});

/** Base options shared by every scenario (mode B, amount 10, period 1 day). */
const baseOptions = (artifact: Artifact, escrow: bigint) => ({
  mode: MODE_B,
  amount: 10n,
  period: DAY,
  escrow,
  creationTime: T,
  artifact,
});

const modularSub = (mainV3: Artifact, escrow: bigint): ModularSub => {
  const sub = scenario(baseOptions(mainV3, escrow));
  return { sub, auxes: buildAuxes(sub.provider) };
};

/** Registers an immutable aux NFT (category `stateCategory`, commitment `id`). */
const addAuxUtxo = (m: ModularSub, aux: Contract, id: string) =>
  m.sub.provider.addUtxo(aux.lockingBytecode, {
    txid: randomCategory(),
    vout: 0,
    satoshis: 2000n,
    token: {
      category: m.sub.stateCategoryDisplay,
      amount: 0n,
      nft: { capability: 'none', commitment: id },
    },
  });

/** The aux NFT output (category `stateCategory`, commitment `id`, locked to `aux`). */
const auxOutput = (m: ModularSub, aux: Contract, id: string, sats = 2000n): Output => ({
  to: hexToBin(aux.lockingBytecode),
  amount: sats,
  token: {
    category: m.sub.stateCategoryDisplay,
    amount: 0n,
    nft: { capability: 'none', commitment: id },
  },
});

// ---------------------------------------------------------------------------
// Monolith rare-function txs (canonical harness layout)
// ---------------------------------------------------------------------------

/** Monolith `modify` (mutual consent) — the harness builder. */
const monoModify = (sub: Scenario) => sub.modifyMutual(20n, DAY);

/** Monolith `setPkh` — move the service role, authorised by its holder. */
const monoSetPkh = (sub: Scenario) => {
  const newService = makeRole('newService', 0x44);
  return sub.setPkh({ service: newService.pkh }, sub.service);
};

/** Monolith `withdraw` — the harness builder. */
const monoWithdraw = (sub: Scenario) => sub.withdraw();

/** Monolith `reactivate` (in arrears) — the harness builder; funds one fresh period. */
const monoReactivate = (sub: Scenario, extraFunding: bigint) => sub.reactivate(extraFunding);

/** Monolith `migrate` — the harness builder. */
const monoMigrate = (sub: Scenario) => sub.migrate(randomCategory(), 10n, 10n, 11n);

/** Monolith `cancel` — the harness builder (escrow is burned, so opt in). */
const monoCancel = (sub: Scenario) => {
  const tx = sub.cancel();
  (tx as unknown as { options: Record<string, unknown> }).options.allowImplicitFungibleTokenBurn = true;
  return tx;
};

// ---------------------------------------------------------------------------
// Modular rare-function txs (main-v3 + aux)
// ---------------------------------------------------------------------------

/**
 * `modify` → main.noSettle(newCommitment, fundsCat, totalIn) + no-settle-aux.modify.
 * Outputs: 0 state, 1 funds, 2 aux.
 */
const modModify = (m: ModularSub) => {
  const { sub, auxes } = m;
  const next = { ...sub.state, amountNext: 20n, periodNext: DAY };
  const auxUtxo = addAuxUtxo(m, auxes.noSettle, '02');
  const tx = sub.base(() => sub.unlock()['noSettle']!(encodeCommitment(next), sub.fundsCategory, sub.currentEscrow, 0n));
  tx.addInput(auxUtxo, auxes.noSettle.unlock['modify']!(binToHex(sub.supporter.pkh), binToHex(sub.supportee.pkh), sub.fundsCategory));
  tx.addInput(sub.input(sub.supporter), sub.supporter.template.unlockP2PKH());
  tx.addInput(sub.input(sub.supportee), sub.supportee.template.unlockP2PKH());
  tx.addOutput(sub.stateOutput(encodeCommitment(next)));
  tx.addOutput(sub.fundsOutput(sub.fundsCategoryDisplay, sub.currentEscrow));
  tx.addOutput(auxOutput(m, auxes.noSettle, '02'));
  return tx.addBchChangeOutputIfNeeded({ to: sub.supporter.lock, feeRate: 1 });
};

/**
 * `setPkh` → main.noSettle(newCommitment, fundsCat, totalIn) + no-settle-aux.setPkh.
 * Outputs: 0 state, 1 funds, 2 aux.
 */
const modSetPkh = (m: ModularSub) => {
  const { sub, auxes } = m;
  const newService = makeRole('newService', 0x44);
  const next = { ...sub.state, servicePkh: newService.pkh };
  const auxUtxo = addAuxUtxo(m, auxes.noSettle, '02');
  const tx = sub.base(() => sub.unlock()['noSettle']!(encodeCommitment(next), sub.fundsCategory, sub.currentEscrow, 0n));
  tx.addInput(auxUtxo, auxes.noSettle.unlock['setPkh']!(binToHex(sub.service.pkh), sub.fundsCategory));
  tx.addInput(sub.input(sub.service), sub.service.template.unlockP2PKH());
  tx.addOutput(sub.stateOutput(encodeCommitment(next)));
  tx.addOutput(sub.fundsOutput(sub.fundsCategoryDisplay, sub.currentEscrow));
  tx.addOutput(auxOutput(m, auxes.noSettle, '02'));
  return tx.addBchChangeOutputIfNeeded({ to: sub.service.lock, feeRate: 1 });
};

/**
 * `reactivate` → main.noSettle(newCommitment, fundsCat, escrowOut) +
 * no-settle-aux.reactivate. The escrow shrinks: the supportee is paid the whole
 * escrow minus the seed, the service the per-period fee, and `SEED + newFunds`
 * stays locked. Outputs: 0 supportee, 1 service, 2 state, 3 funds, 4 aux.
 */
const modReactivate = (m: ModularSub, extraFunding: bigint) => {
  const { sub, auxes } = m;
  const spendable = sub.currentEscrow - SEED;
  const n = BigInt(Math.floor((sub.now - sub.state.lastPeriodTime) / sub.state.period));
  const mPeriods = spendable / sub.state.amount;
  const mode = sub.state.mode;
  // Mirror the monolith harness: mode B escrows the upcoming period (fee at the
  // boundary, paid by `pull`), mode A prepays it here.
  const fee =
    mPeriods * perPeriodFee(sub.state.amount) +
    (mode === 1 ? 0n : perPeriodFee(sub.state.amountNext));
  const supporteeAmount = spendable + (mode === 1 ? 0n : sub.state.amountNext) - fee;
  const newAnchor = sub.state.lastPeriodTime + Number(n) * sub.state.period;
  const next = {
    ...sub.state,
    amount: sub.state.amountNext,
    period: sub.state.periodNext,
    lastPeriodTime: newAnchor,
  };
  const escrowOut = SEED + (mode === 1 ? extraFunding : extraFunding - sub.state.amountNext);

  const auxUtxo = addAuxUtxo(m, auxes.noSettle, '02');
  const tx = sub.base(() => sub.unlock()['noSettle']!(encodeCommitment(next), sub.fundsCategory, escrowOut, 2n));
  if (extraFunding > 0n) {
    tx.addInput(sub.tokenInput(sub.supporter, sub.fundsCategoryDisplay, extraFunding), sub.supporter.template.unlockP2PKH());
  }
  tx.addInput(auxUtxo, auxes.noSettle.unlock['reactivate']!(binToHex(sub.supporter.pkh), sub.fundsCategory, 4n));
  tx.addInput(sub.input(sub.supporter), sub.supporter.template.unlockP2PKH());
  tx.addOutput(sub.paymentOutput(sub.supportee, sub.fundsCategoryDisplay, supporteeAmount));
  tx.addOutput(sub.paymentOutput(sub.service, sub.fundsCategoryDisplay, fee));
  tx.addOutput(sub.stateOutput(encodeCommitment(next)));
  tx.addOutput(sub.fundsOutput(sub.fundsCategoryDisplay, escrowOut));
  tx.addOutput(auxOutput(m, auxes.noSettle, '02'));
  return tx.addBchChangeOutputIfNeeded({ to: sub.supporter.lock, feeRate: 1 });
};

/**
 * `withdraw` → main.fundSettle + settle-aux.withdraw. Outputs: 0 state, 1 funds
 * (retained), 2 payout, 3 aux.
 */
const modWithdraw = (m: ModularSub) => {
  const { sub, auxes } = m;
  const s = sub.settlement();
  const next = { ...sub.state, ...promote(s) };
  const retained = s.owedPreSettle - s.gross + SEED;
  const payout = sub.currentEscrow - s.gross - retained;
  const auxUtxo = addAuxUtxo(m, auxes.settle, '01');
  const tx = sub.base(() => sub.unlock()['fundSettle']!(retained));
  // main.fundSettle layout: [0/1 settle], state, funds(retained), payout, aux.
  const payoutIdx = s.gross > 0n ? 4n : 2n;
  const auxIdx = s.gross > 0n ? 5n : 3n;
  tx.addInput(auxUtxo, auxes.settle.unlock['withdraw']!(binToHex(sub.supporter.pkh), sub.fundsCategory, payout, payoutIdx, auxIdx));
  tx.addInput(sub.input(sub.supporter), sub.supporter.template.unlockP2PKH());
  // `fundSettle` runs `settle()`: when gross > 0 outputs 0/1 must be the
  // supportee/service payments (the monolith `withdraw` layout).
  if (s.gross > 0n) {
    tx.addOutput(sub.paymentOutput(sub.supportee, sub.fundsCategoryDisplay, s.paid));
    tx.addOutput(sub.paymentOutput(sub.service, sub.fundsCategoryDisplay, s.fee));
  }
  tx.addOutput(sub.stateOutput(encodeCommitment(next)));
  tx.addOutput(sub.fundsOutput(sub.fundsCategoryDisplay, retained));
  tx.addOutput(sub.paymentOutput(sub.supporter, sub.fundsCategoryDisplay, payout));
  // The aux is recreated at the output right after main's state/funds outputs.
  tx.addOutput(auxOutput(m, auxes.settle, '01'));
  return tx.addBchChangeOutputIfNeeded({ to: sub.supporter.lock, feeRate: 1 });
};

/**
 * `migrate` → main.migrateCancel(newFundsCategory, newCommitment) +
 * migrateCancel-aux.migrate (the ONLY aux). Outputs: 0 state, 1 new funds,
 * 2 old remainder, 3 aux.
 */
const modMigrate = (m: ModularSub) => {
  const { sub, auxes } = m;
  const s = sub.settlement();
  const newInternal = randomCategory();
  const newDisplay = toDisplay(newInternal);
  const next = {
    ...sub.state,
    amount: 10n,
    amountNext: 10n,
    lastPeriodTime: s.newLastPeriodTime,
    fundsCategory: hexToBin(newInternal),
  };
  const funding = 11n;
  const auxUtxo = addAuxUtxo(m, auxes.migrateCancel, '03');
  const tx = sub.base(() => sub.unlock()['migrateCancel']!(newInternal, encodeCommitment(next)));
  tx.addInput(sub.tokenInput(sub.supporter, newDisplay, funding), sub.supporter.template.unlockP2PKH());
  tx.addInput(auxUtxo, auxes.migrateCancel.unlock['migrate']!(binToHex(sub.supporter.pkh), binToHex(sub.supportee.pkh)));
  tx.addInput(sub.input(sub.supportee), sub.supportee.template.unlockP2PKH());
  // `migrateCancel` runs `settle()`: when gross > 0 outputs 0/1 must be the
  // supportee/service payments (the monolith `migrate` layout).
  if (s.gross > 0n) {
    tx.addOutput(sub.paymentOutput(sub.supportee, sub.fundsCategoryDisplay, s.paid));
    tx.addOutput(sub.paymentOutput(sub.service, sub.fundsCategoryDisplay, s.fee));
  }
  tx.addOutput(sub.stateOutput(encodeCommitment(next)));
  tx.addOutput(sub.fundsOutput(newDisplay, funding));
  const oldRemainder = sub.currentEscrow - s.gross;
  if (oldRemainder > 0n) {
    tx.addOutput(sub.paymentOutput(sub.supporter, sub.fundsCategoryDisplay, oldRemainder));
  }
  tx.addOutput(auxOutput(m, auxes.migrateCancel, '03'));
  return tx.addBchChangeOutputIfNeeded({ to: sub.supporter.lock, feeRate: 1 });
};

/**
 * `cancel` → main.migrateCancel(newFundsCategory, newCommitment) + all 3 auxs
 * (burned). The state NFT is burned, so `migrateCancel` takes the cancel branch:
 * outputs 0 refund (+ 0/1 settle payments), then the auxs are burned.
 */
const modCancel = (m: ModularSub) => {
  const { sub, auxes } = m;
  const s = sub.settlement();
  const settleUtxo = addAuxUtxo(m, auxes.settle, '01');
  const noSettleUtxo = addAuxUtxo(m, auxes.noSettle, '02');
  const mcUtxo = addAuxUtxo(m, auxes.migrateCancel, '03');
  const tx = sub.base(() => sub.unlock()['migrateCancel']!(randomCategory(), encodeCommitment(sub.state)));
  // The escrow is burned (cancel has no funds output); CashScript requires opt-in.
  (tx as unknown as { options: Record<string, unknown> }).options.allowImplicitFungibleTokenBurn = true;
  tx.addInput(settleUtxo, auxes.settle.unlock['cancel']!());
  tx.addInput(noSettleUtxo, auxes.noSettle.unlock['cancel']!());
  tx.addInput(mcUtxo, auxes.migrateCancel.unlock['cancel']!(binToHex(sub.supporter.pkh), binToHex(sub.supportee.pkh), binToHex(sub.service.pkh)));
  tx.addInput(sub.input(sub.service), sub.service.template.unlockP2PKH());
  if (s.gross > 0n) {
    tx.addOutput(sub.paymentOutput(sub.supportee, sub.fundsCategoryDisplay, s.paid));
    tx.addOutput(sub.paymentOutput(sub.service, sub.fundsCategoryDisplay, s.fee));
  }
  tx.addOutput(sub.paymentOutput(sub.supporter, sub.fundsCategoryDisplay, sub.currentEscrow - s.gross));
  return tx.addBchChangeOutputIfNeeded({ to: sub.service.lock, feeRate: 1 });
};

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('modularity spike — rare functions, monolith vs modular', () => {
  const monolith = compile(SRC.monolith);
  const mainV3 = compile(SRC.mainV3);
  const auxArtifacts = {
    settle: compile(SRC.settleAux),
    noSettle: compile(SRC.noSettleAux),
    migrateCancel: compile(SRC.migrateCancelAux),
  };
  const factoryV3 = compile(SRC.factoryV3);

  it('main v3 exposes the three entry points and noSettle takes escrowOut', () => {
    expect(mainV3.abi.map((f) => f.name).sort()).toEqual(['fundSettle', 'migrateCancel', 'noSettle']);
    const noSettle = mainV3.abi.find((f) => f.name === 'noSettle')!;
    expect(noSettle.inputs.map((i) => i.name)).toEqual(['newCommitment', 'fundsCat', 'escrowOut', 'outIdx']);
  });

  it('factory v3 creates the 3 aux NFTs at genesis', async () => {
    const p = provider();
    const supporter = makeRole('supporter', 0x11);
    const fundsCat = randomCategory();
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
    const fac = new Contract(factoryV3, [binToHex(commitment)], { provider: p, contractType: 'p2sh32' });
    const cat = randomCategory();
    const main = new Contract(mainV3, [toDisplay(cat)], { provider: p, contractType: 'p2sh32' });
    const auxes = buildAuxes(p);

    const build = (withAuxes: boolean) => {
      const tx = new TransactionBuilder({ provider: p }).setLocktime(T);
      tx.addInput(p.addUtxo(fac.lockingBytecode, { txid: cat, vout: 0, satoshis: 2000n }), fac.unlock['create']!());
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
      if (withAuxes) {
        const auxOut = (aux: Contract, id: string): Output => ({
          to: hexToBin(aux.lockingBytecode),
          amount: 2000n,
          token: { category: cat, amount: 0n, nft: { capability: 'none', commitment: id } },
        });
        tx.addOutput(auxOut(auxes.settle, '01'));
        tx.addOutput(auxOut(auxes.noSettle, '02'));
        tx.addOutput(auxOut(auxes.migrateCancel, '03'));
      }
      tx.addBchChangeOutputIfNeeded({ to: supporter.lock, feeRate: 1 });
      return tx;
    };

    await expect(build(true).send()).resolves.toBeDefined();
    const { message } = await requireError(build(false));
    expect(message).toMatch(/factory: expected exactly one settle-aux NFT/);
  });

  it('reports main-v3 + aux redeem-script sizes', () => {
    const p = provider();
    const sizes = {
      'main-v3': redeemBytes(new Contract(mainV3, [randomCategory()], { provider: p, contractType: 'p2sh32' })),
      'settle-aux': redeemBytes(new Contract(auxArtifacts.settle, [], { provider: p, contractType: 'p2sh32' })),
      'no-settle-aux': redeemBytes(new Contract(auxArtifacts.noSettle, [], { provider: p, contractType: 'p2sh32' })),
      'migrateCancel-aux': redeemBytes(new Contract(auxArtifacts.migrateCancel, [], { provider: p, contractType: 'p2sh32' })),
    };
    console.log('\nmodular redeem-script sizes (B):', JSON.stringify(sizes));
    console.log(`total aux ${sizes['settle-aux'] + sizes['no-settle-aux'] + sizes['migrateCancel-aux']} B`);
    console.log('');
    expect(sizes['main-v3']).toBeGreaterThan(0);
  });

  // -- VM-acceptance ---------------------------------------------------------

  it('VM-accepts the monolith rare-function txs', async () => {
    const modify = scenario(baseOptions(monolith, 101n));
    await expect(monoModify(modify).send()).resolves.toBeDefined();

    const setPkh = scenario(baseOptions(monolith, 101n));
    await expect(monoSetPkh(setPkh).send()).resolves.toBeDefined();

    const withdraw = scenario(baseOptions(monolith, 101n));
    withdraw.advance(DAY);
    await expect(monoWithdraw(withdraw).send()).resolves.toBeDefined();

    const reactivate = scenario(baseOptions(monolith, 5n));
    reactivate.advance(DAY);
    await expect(monoReactivate(reactivate, 11n).send()).resolves.toBeDefined();

    const migrate = scenario(baseOptions(monolith, 101n));
    migrate.advance(DAY);
    await expect(monoMigrate(migrate).send()).resolves.toBeDefined();

    const cancel = scenario(baseOptions(monolith, 101n));
    cancel.advance(DAY);
    await expect(monoCancel(cancel).send()).resolves.toBeDefined();
  });

  it('VM-accepts the modular rare-function txs (main-v3 + aux)', async () => {
    await expect(modModify(modularSub(mainV3, 101n)).send()).resolves.toBeDefined();
    await expect(modSetPkh(modularSub(mainV3, 101n)).send()).resolves.toBeDefined();

    const withdraw = modularSub(mainV3, 101n);
    withdraw.sub.advance(DAY);
    await expect(modWithdraw(withdraw).send()).resolves.toBeDefined();

    const reactivate = modularSub(mainV3, 5n);
    reactivate.sub.advance(DAY);
    await expect(modReactivate(reactivate, 11n).send()).resolves.toBeDefined();

    const migrate = modularSub(mainV3, 101n);
    migrate.sub.advance(DAY);
    await expect(modMigrate(migrate).send()).resolves.toBeDefined();

    const cancel = modularSub(mainV3, 101n);
    cancel.sub.advance(DAY);
    await expect(modCancel(cancel).send()).resolves.toBeDefined();
  });

  // -- Sizes -----------------------------------------------------------------

  it('reports the rare-function size table (monolith vs modular)', () => {
    const rows = [
      { fn: 'modify', mono: txBytes(monoModify(scenario(baseOptions(monolith, 101n)))), mod: txBytes(modModify(modularSub(mainV3, 101n))) },
      { fn: 'setPkh', mono: txBytes(monoSetPkh(scenario(baseOptions(monolith, 101n)))), mod: txBytes(modSetPkh(modularSub(mainV3, 101n))) },
      { fn: 'withdraw', mono: (() => { const s = scenario(baseOptions(monolith, 101n)); s.advance(DAY); return txBytes(monoWithdraw(s)); })(), mod: (() => { const s = modularSub(mainV3, 101n); s.sub.advance(DAY); return txBytes(modWithdraw(s)); })() },
      { fn: 'reactivate', mono: (() => { const s = scenario(baseOptions(monolith, 5n)); s.advance(DAY); return txBytes(monoReactivate(s, 11n)); })(), mod: (() => { const s = modularSub(mainV3, 5n); s.sub.advance(DAY); return txBytes(modReactivate(s, 11n)); })() },
      { fn: 'migrate', mono: (() => { const s = scenario(baseOptions(monolith, 101n)); s.advance(DAY); return txBytes(monoMigrate(s)); })(), mod: (() => { const s = modularSub(mainV3, 101n); s.sub.advance(DAY); return txBytes(modMigrate(s)); })() },
      { fn: 'cancel', mono: (() => { const s = scenario(baseOptions(monolith, 101n)); s.advance(DAY); return txBytes(monoCancel(s)); })(), mod: (() => { const s = modularSub(mainV3, 101n); s.sub.advance(DAY); return txBytes(modCancel(s)); })() },
    ];

    console.log('\nrare functions — monolith vs modular (tx bytes)');
    console.log('function   | monolith B | modular B | Δ (modular − monolith)');
    for (const r of rows) {
      console.log(`${r.fn.padEnd(10)} | ${String(r.mono).padStart(10)} | ${String(r.mod).padStart(9)} | ${String(r.mod - r.mono).padStart(6)}`);
    }
    console.log('');
    expect(rows).toHaveLength(6);
  });
});
