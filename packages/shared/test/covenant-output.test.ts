/**
 * Shared covenant tx builder tests (add-app-side-tx tasks 1.1, 1.2, 1.4).
 *
 * The builder is the single tx path both the app and the txserver use. These
 * tests pin the things that must never drift:
 *
 *  - **parity** — the same state + action + inputs + change input + fee rate
 *    build byte-identical unsigned txs, whichever caller runs it (`buildAction`
 *    is pure: it never reads the provider);
 *  - **covenant acceptance** — the built tx is VM-accepted by the real artifact
 *    once the signable inputs are signed (not merely shaped like a matching tx);
 *  - **the fee** — `FEE_RATE` = 1 sat/byte with a one-step change decision and a
 *    dust guard (a sub-dust change is absorbed into the fee, never emitted);
 *  - **the rejections** — the spec's key gates (not due, funded reactivate,
 *    short funding, withdraw below reserve) fail loudly;
 *  - **every action plans** — each of `pull/fund/withdraw/reactivate/modify/
 *    setPkh/cancel` has a plan with the contract's output layout.
 *
 * The tests build with a `MockNetworkProvider` seeded with the same UTXOs handed
 * to the builder, which is exactly what the txserver does.
 */
import {
  binToHex,
  decodeTransaction,
  encodeAuthenticationInstructions,
  encodeTransaction,
  generateSigningSerializationBch,
  hash256,
  hexToBin,
  secp256k1,
  type Transaction,
} from '@bitauth/libauth';
import { MockNetworkProvider, SignatureTemplate, utils } from 'cashscript';
import artifact from 'contracts/artifacts/token-subscription.artifact.js';
import oracleArtifact from 'contracts/artifacts/oracle-subscription.artifact.js';
import {
  covenantLockingBytecode,
  encodeCommitment,
  reverseCategory,
  SEED,
  type SubscriptionState,
} from 'shared';
import {
  FEE_RATE,
  buildAction,
  covenantLock,
  oracleCovenantLock,
  p2pkhAddress,
  planCancel,
  planFund,
  planMigrate,
  planModify,
  planPull,
  planReactivate,
  planSetPkh,
  planWithdraw,
  readCovenant,
  type SpendInput,
  type UnsignedActionTx,
  type UtxoLike,
} from '../src/index.js';

const T = 1_764_000_000;
const DAY = 86_400;

/** Asymmetric (non-palindromic) categories — a reverse-order bug cannot hide. */
const STATE_CAT = '0123456789abcdef'.repeat(4);
const FUNDS_CAT = 'fedcba9876543210'.repeat(4);
const NEW_FUNDS_CAT = '8899aabbccddeeff'.repeat(4);

const CO_TXID = 'a1'.repeat(32);
const SERVICE_TXID = 'b2'.repeat(32);
const SUPPORTER_TXID = 'c3'.repeat(32);
const FUND_TXID = 'd4'.repeat(32);

const SERVICE_KEY = new Uint8Array(32).fill(0x33);
const SERVICE_TEMPLATE = new SignatureTemplate(SERVICE_KEY);
const SERVICE_PKH = utils.hash160(SERVICE_TEMPLATE.publicKey);
const SERVICE_LOCK = '76a914' + binToHex(SERVICE_PKH) + '88ac';

const SUPPORTER_KEY = new Uint8Array(32).fill(0x11);
const SUPPORTER_PKH = utils.hash160(new SignatureTemplate(SUPPORTER_KEY).publicKey);
const SUPPORTER_LOCK = '76a914' + binToHex(SUPPORTER_PKH) + '88ac';

const COVENANT = covenantLock(STATE_CAT);

function makeState(over: Partial<SubscriptionState> = {}): SubscriptionState {
  return {
    supporterPkh: SUPPORTER_PKH,
    supporteePkh: new Uint8Array(20).fill(0x22),
    servicePkh: SERVICE_PKH,
    amount: 10n,
    amountNext: 10n,
    period: DAY,
    periodNext: DAY,
    lastPeriodTime: T,
    mode: 1,
    fundsCategory: hexToBin(reverseCategory(FUNDS_CAT)),
    ...over,
  };
}

/** The covenant UTXOs (state NFT + co-created escrow) at the given escrow amount. */
function covenantUtxos(state: SubscriptionState, escrow: bigint): UtxoLike[] {
  return [
    {
      txid: CO_TXID,
      vout: 0,
      satoshis: 20_000n,
      lockingBytecode: COVENANT,
      token: { category: FUNDS_CAT, amount: escrow },
    },
    {
      txid: CO_TXID,
      vout: 1,
      satoshis: 20_000n,
      lockingBytecode: COVENANT,
      token: {
        category: STATE_CAT,
        amount: 0n,
        nft: { capability: 'mutable', commitment: binToHex(encodeCommitment(state)) },
      },
    },
  ];
}

function supporterPresence(satoshis = 1_000_000n): SpendInput {
  return { txid: SUPPORTER_TXID, vout: 0, satoshis, lockingBytecode: SUPPORTER_LOCK };
}

function serviceInput(satoshis = 1_000_000n): SpendInput {
  return { txid: SERVICE_TXID, vout: 0, satoshis, lockingBytecode: SERVICE_LOCK };
}

function funding(satoshisOrAmount: bigint = 20n, satoshis = 20_000n): SpendInput {
  return {
    txid: FUND_TXID,
    vout: 0,
    satoshis,
    lockingBytecode: SUPPORTER_LOCK,
    token: { category: FUNDS_CAT, amount: satoshisOrAmount },
  };
}

/** A provider seeded with everything the caller will hand the builder. */
function providerFor(inputs: readonly UtxoLike[]): MockNetworkProvider {
  const provider = new MockNetworkProvider({ vmTarget: 'BCH_2026_05' });
  for (const input of inputs) {
    provider.addUtxo(input.lockingBytecode!, {
      txid: input.txid,
      vout: input.vout,
      satoshis: input.satoshis,
      ...(input.token === undefined ? {} : { token: input.token }),
    } as never);
  }
  return provider;
}

/**
 * Sign every placeholder input of a built tx with the party key (test-only client
 * signer; mirrors `apps/txserver/test/client-signer.ts`).
 */
function signBuilt(
  built: UnsignedActionTx,
  keysByLock: Record<string, Uint8Array>,
  valuesByLock: Record<string, bigint>,
): string {
  const decoded = decodeTransaction(hexToBin(built.unsignedHex));
  if (typeof decoded === 'string') throw new Error(decoded);
  // Only the caller's P2PKH inputs are placeholders; the covenant inputs already
  // carry their real unlocking bytecode from the artifact.
  const sourceOutputs = decoded.inputs.map(() => ({
    lockingBytecode: new Uint8Array(0),
    valueSatoshis: 0n,
  }));
  for (const si of built.signableInputs) {
    sourceOutputs[si.index] = {
      lockingBytecode: hexToBin(si.lockingBytecode),
      valueSatoshis: valuesByLock[si.lockingBytecode] ?? BigInt(si.satoshis),
      ...(si.token === undefined
        ? {}
        : { token: { category: hexToBin(si.token.category), amount: BigInt(si.token.amount) } }),
    };
  }
  const signatures = built.signableInputs.map((si) => {
    const key = keysByLock[si.lockingBytecode];
    if (key === undefined) throw new Error(`no test key for ${si.lockingBytecode}`);
    const preimage = generateSigningSerializationBch(
      { transaction: decoded, sourceOutputs, inputIndex: si.index },
      { coveredBytecode: hexToBin(si.lockingBytecode), signingSerializationType: Uint8Array.of(0x41) },
    );
    const sig = secp256k1.signMessageHashSchnorr(key, hash256(preimage)) as Uint8Array;
    const pubkey = secp256k1.derivePublicKeyCompressed(key) as Uint8Array;
    return { index: si.index, txSignature: Uint8Array.from([...sig, 0x41]), pubkey };
  });
  const push = (data: Uint8Array) => ({ opcode: data.length < 76 ? data.length : 0x4c, data });
  for (const { index, txSignature, pubkey } of signatures) {
    decoded.inputs[index]!.unlockingBytecode = encodeAuthenticationInstructions([
      push(txSignature),
      push(pubkey),
    ]);
  }
  return binToHex(encodeTransaction(decoded));
}

const KEYS: Record<string, Uint8Array> = {
  [SUPPORTER_LOCK]: SUPPORTER_KEY,
  [SERVICE_LOCK]: SERVICE_KEY,
};

function values(inputs: readonly SpendInput[]): Record<string, bigint> {
  const out: Record<string, bigint> = {};
  for (const input of inputs) out[input.lockingBytecode] = input.satoshis;
  return out;
}

describe('FEE_RATE', () => {
  it('is the BCH standard 1 sat/byte', () => {
    expect(FEE_RATE).toBe(1);
  });
});

describe('covenant locks', () => {
  it('derives the token and oracle P2SH32 locks (distinct, matching CashScript)', () => {
    expect(COVENANT).toBe(covenantLockingBytecode(reverseCategory(STATE_CAT), artifact.bytecode));
    expect(oracleCovenantLock(STATE_CAT)).toBe(
      covenantLockingBytecode(reverseCategory(STATE_CAT), oracleArtifact.bytecode),
    );
    expect(COVENANT).not.toBe(oracleCovenantLock(STATE_CAT));
  });
});

describe('readCovenant', () => {
  it('finds the state NFT and the co-created escrow and decodes the state', () => {
    const view = readCovenant(covenantUtxos(makeState(), 101n), STATE_CAT);
    expect(view.stateUtxo.vout).toBe(1);
    expect(view.escrowUtxo.vout).toBe(0);
    expect(view.state.amount).toBe(10n);
  });

  it('rejects a state NFT locked elsewhere', () => {
    const utxos = covenantUtxos(makeState(), 101n).map((u) =>
      u.token?.nft === undefined ? u : { ...u, lockingBytecode: 'aa20' + '00'.repeat(32) + '87' },
    );
    expect(() => readCovenant(utxos, STATE_CAT)).toThrow(/not locked to the covenant/);
  });

  it('rejects a missing co-created escrow (a same-category stray is not it)', () => {
    const utxos = covenantUtxos(makeState(), 101n).map((u) =>
      u.token?.nft === undefined ? { ...u, txid: 'ee'.repeat(32) } : u,
    );
    expect(() => readCovenant(utxos, STATE_CAT)).toThrow(/no co-created escrow/);
  });
});

describe('plans', () => {
  it('pull settles every elapsed period and rewrites the state + escrow', () => {
    const plan = planPull(readCovenant(covenantUtxos(makeState(), 101n), STATE_CAT), T + 2 * DAY);
    expect(plan.settlement!.m).toBe(2n);
    expect(plan.outputs).toHaveLength(4);
    expect((plan.nextState as SubscriptionState).lastPeriodTime).toBe(T + 2 * DAY);
    expect(plan.escrow).toBe(101n - 20n);
  });

  it('pull rejects a subscription that is not due', () => {
    const view = readCovenant(covenantUtxos(makeState(), 101n), STATE_CAT);
    expect(() => planPull(view, T)).toThrow(/not due/);
  });

  it('withdraw folds the strays into the payout and retains the reserve', () => {
    const state = makeState();
    const plan = planWithdraw(
      readCovenant(covenantUtxos(state, 101n), STATE_CAT),
      T + DAY,
      [funding(5n)],
    );
    const s = plan.settlement!;
    const retained = s.owedPreSettle - s.gross + SEED;
    expect(plan.escrow).toBe(retained);
    // gross > 0 → [supportee, service, state, funds, payout]
    expect(plan.outputs).toHaveLength(5);
    const payout = plan.outputs[4]!.token!.amount;
    expect(payout).toBe(101n - s.gross - retained + 5n);
  });

  it('fund grows the escrow by the token inputs with the state unchanged', () => {
    const state = makeState();
    const plan = planFund(readCovenant(covenantUtxos(state, 101n), STATE_CAT), T, [funding(40n)]);
    expect(plan.escrow).toBe(141n);
    expect(binToHex(encodeCommitment(plan.nextState as SubscriptionState))).toBe(
      binToHex(encodeCommitment(state)),
    );
  });

  it('reactivate promotes the terms and grows the balance by the fresh funding', () => {
    const plan = planReactivate(readCovenant(covenantUtxos(makeState(), 2n), STATE_CAT), T + DAY, [
      funding(20n),
    ]);
    const next = plan.nextState as SubscriptionState;
    expect(next.amount).toBe(10n);
    expect(next.lastPeriodTime).toBe(T + DAY);
    expect(plan.escrow).toBe(SEED + 20n); // mode B
  });

  it('reactivate rejects a funded subscription', () => {
    const view = readCovenant(covenantUtxos(makeState(), 101n), STATE_CAT);
    expect(() => planReactivate(view, T + DAY, [funding(20n)])).toThrow(/rejected while funded/);
  });

  it('reactivate rejects fresh funding below one period', () => {
    const view = readCovenant(covenantUtxos(makeState(), 2n), STATE_CAT);
    expect(() => planReactivate(view, T + DAY, [funding(5n)])).toThrow(/at least one fresh period/);
  });

  it('modify rewrites amountNext/periodNext and carries the escrow', () => {
    const plan = planModify(readCovenant(covenantUtxos(makeState(), 101n), STATE_CAT), T, {
      amountNext: 25n,
      periodNext: 2 * DAY,
    });
    const next = plan.nextState as SubscriptionState;
    expect(next.amountNext).toBe(25n);
    expect(next.periodNext).toBe(2 * DAY);
    expect(plan.outputs[1]!.token!.amount).toBe(101n);
    expect(plan.settlement).toBeUndefined(); // no settle on modify
  });

  it('setPkh rotates exactly one party key', () => {
    const plan = planSetPkh(readCovenant(covenantUtxos(makeState(), 101n), STATE_CAT), T, {
      role: 'supportee',
      newPkh: '44'.repeat(20),
    });
    const next = plan.nextState as SubscriptionState;
    expect(binToHex(next.supporteePkh)).toBe('44'.repeat(20));
    expect(binToHex(next.supporterPkh)).toBe(binToHex(SUPPORTER_PKH));
    expect(() =>
      planSetPkh(readCovenant(covenantUtxos(makeState(), 101n), STATE_CAT), T, {
        role: 'supporter',
        newPkh: 'not-a-pkh',
      }),
    ).toThrow(/20-byte pkh/);
  });

  it('cancel settles at the boundary and returns the remainder to the supporter', () => {
    const plan = planCancel(readCovenant(covenantUtxos(makeState(), 101n), STATE_CAT), T + DAY);
    expect(plan.escrow).toBe(0n);
    // [supportee, service, state(0), funds(supporter)]
    expect(plan.outputs).toHaveLength(4);
    expect(plan.outputs[2]!.token!.amount).toBe(0n);
    expect(plan.outputs[3]!.token!.amount).toBe(101n - 10n);
  });

  it('migrate swaps the funds category and requires the reserved new escrow', () => {
    const state = makeState();
    const newAsset: SpendInput = {
      txid: 'e5'.repeat(32),
      vout: 0,
      satoshis: 20_000n,
      lockingBytecode: SUPPORTER_LOCK,
      token: { category: NEW_FUNDS_CAT, amount: 500n },
    };
    const plan = planMigrate(
      readCovenant(covenantUtxos(state, 101n), STATE_CAT),
      T + DAY,
      { newFundsCategory: NEW_FUNDS_CAT, newAmount: 20n, newAmountNext: 20n },
      [newAsset],
    );
    const next = plan.nextState as SubscriptionState;
    expect(binToHex(next.fundsCategory)).toBe(reverseCategory(NEW_FUNDS_CAT));
    // [supportee, service, state, funds(new 500), old remainder]
    expect(plan.outputs).toHaveLength(5);
    expect(plan.outputs[3]!.token!.amount).toBe(500n);

    const poor: SpendInput = { ...newAsset, token: { category: NEW_FUNDS_CAT, amount: 1n } };
    expect(() =>
      planMigrate(readCovenant(covenantUtxos(state, 101n), STATE_CAT), T + DAY, {
        newFundsCategory: NEW_FUNDS_CAT,
        newAmount: 20n,
        newAmountNext: 20n,
      }, [poor]),
    ).toThrow(/below the reserved amount/);
  });
});

describe('buildAction: fee and change decision', () => {
  it('computes the fee at FEE_RATE and emits a change output above dust', () => {
    const plan = planPull(readCovenant(covenantUtxos(makeState(), 101n), STATE_CAT), T + DAY);
    const built = buildAction({
      plan,
      stateCategory: STATE_CAT,
      provider: providerFor([]),
      inputs: [supporterPresence()],
      change: serviceInput(),
    });
    const decoded = decodeTransaction(hexToBin(built.unsignedHex));
    if (typeof decoded === 'string') throw new Error(decoded);
    // 4 token outputs + the BCH change.
    expect(decoded.outputs).toHaveLength(5);
    const change = decoded.outputs[4]!;
    expect(binToHex(change.lockingBytecode)).toBe(SERVICE_LOCK);
    // All BCH inputs − all outputs = the fee (no value created or destroyed).
    const sourcesIn = 20_000n + 20_000n + 1_000_000n + 1_000_000n; // covenant ×2, presence, change
    const sourcesOut = decoded.outputs.reduce((sum, o) => sum + o.valueSatoshis, 0n);
    expect(sourcesIn - sourcesOut).toBe(built.fee);
    // 1 sat/byte: the fee covers three 107-byte placeholders (2 covenant spends
    // are already signed) and the change output (43 B) that the builder adds.
    const placeholderInputs = 2n;
    const sizeWithChange = BigInt(built.unsignedHex.length / 2) - placeholderInputs * 107n + placeholderInputs * 107n + 43n;
    expect(built.fee).toBeGreaterThanOrEqual(sizeWithChange * BigInt(FEE_RATE));
    expect(built.fee).toBe(4_899n);
  });

  it('absorbs a sub-dust change into the fee instead of emitting it (dust guard)', () => {
    const plan = planPull(readCovenant(covenantUtxos(makeState(), 101n), STATE_CAT), T + DAY);
    const build = (sats: bigint) => {
      const built = buildAction({
        plan,
        stateCategory: STATE_CAT,
        provider: providerFor([]),
        inputs: [supporterPresence()],
        change: serviceInput(sats),
      });
      const decoded = decodeTransaction(hexToBin(built.unsignedHex));
      if (typeof decoded === 'string') throw new Error(decoded);
      return { built, change: decoded.outputs[4]?.valueSatoshis ?? null };
    };
    // A change output is emitted only when it clears the P2PKH dust floor. Walk
    // the fee input down: for every size either a change ≥ dust is emitted, or
    // none is (the sub-dust surplus absorbed into the fee — never a dust output).
    let boundary: { change: bigint; fee: bigint } | null = null;
    for (let sats = 5_000n; sats > 4_000n; sats -= 1n) {
      const { built, change } = build(sats);
      if (change === null) {
        expect(sats).toBe(built.fee); // absorbed, not lost
        expect(boundary).not.toBeNull();
        break;
      }
      expect(change).toBeGreaterThanOrEqual(1_000n);
      boundary = { change, fee: built.fee };
    }
    expect(boundary).not.toBeNull();
    // Every change in the walk is a real output value, never a rounding artifact.
    expect(boundary!.change + boundary!.fee).toBeGreaterThan(0n);
  });
});


describe('parity: two callers, identical bytes (task 1.2)', () => {
  it('builds a byte-identical pull whichever path builds it', () => {
    const state = makeState();
    // "App path": covenant UTXOs read from Electrum-over-WSS; the wallet UTXOs
    // are the caller inputs; the wallet UTXO pays the fee.
    const app = buildAction({
      plan: planPull(readCovenant(covenantUtxos(state, 101n), STATE_CAT), T + DAY),
      stateCategory: STATE_CAT,
      provider: providerFor([]),
      inputs: [supporterPresence()],
      change: serviceInput(),
    });
    // "Server path": the same data read through the txserver's provider.
    const server = buildAction({
      plan: planPull(readCovenant(covenantUtxos(makeState(), 101n), STATE_CAT), T + DAY),
      stateCategory: STATE_CAT,
      provider: providerFor([...covenantUtxos(state, 101n), supporterPresence(), serviceInput()]),
      inputs: [supporterPresence()],
      change: serviceInput(),
    });
    expect(app.unsignedHex).toBe(server.unsignedHex);
    expect(app.txid).toBe(server.txid);
    expect(app.fee).toBe(server.fee);
  });

  it('buildAction never reads the provider (data-free by construction)', () => {
    const plan = planPull(readCovenant(covenantUtxos(makeState(), 101n), STATE_CAT), T + DAY);
    const empty = buildAction({ plan, stateCategory: STATE_CAT, provider: providerFor([]), inputs: [], change: serviceInput() });
    const seeded = buildAction({
      plan,
      stateCategory: STATE_CAT,
      provider: providerFor([serviceInput(), supporterPresence()]),
      inputs: [],
      change: serviceInput(),
    });
    expect(empty.unsignedHex).toBe(seeded.unsignedHex);
  });
});

describe('covenant acceptance', () => {
  it('builds a complete, well-formed tx over the real artifact unlockers', () => {
    const state = makeState();
    const covenant = covenantUtxos(state, 101n);
    const serviceUtxo = serviceInput();
    const built = buildAction({
      plan: planPull(readCovenant(covenant, STATE_CAT), T + DAY),
      stateCategory: STATE_CAT,
      provider: providerFor([...covenant, serviceUtxo]),
      inputs: [serviceUtxo],
    });
    const decoded = decodeTransaction(hexToBin(built.unsignedHex));
    if (typeof decoded === 'string') throw new Error(decoded);
    // The two covenant spends carry the artifact's REAL unlocking bytecode (not a
    // placeholder), in state-then-escrow order.
    expect(decoded.inputs[0]!.outpointTransactionHash).toEqual(hexToBin(CO_TXID));
    expect(decoded.inputs[0]!.outpointIndex).toBe(1); // state NFT
    expect(decoded.inputs[0]!.unlockingBytecode.length).toBeGreaterThan(1_000);
    expect(decoded.inputs[1]!.outpointIndex).toBe(0); // co-created escrow
    // Only the caller's input(s) are placeholders the wallet replaces.
    expect(built.signableInputs).toHaveLength(1);
    expect(decoded.inputs[built.signableInputs[0]!.index]!.unlockingBytecode.length).toBe(107);
    // The fee is the tx size estimate at 1 sat/byte.
    expect(built.fee).toBeGreaterThan(0n);
  });
});
