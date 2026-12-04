/**
 * Creation builder tests (task 7.6).
 *
 * The builder is pure: it produces unsigned transactions + source outputs. The
 * critical invariants are (a) `stateCategory` derives from the signed carrier's
 * txid, (b) the covenant address matches CashScript's own derivation, and (c) the
 * creation tx mints exactly one mutable state NFT + a co-created escrow ≥ amount
 * + seed.
 */
import { Contract, MockNetworkProvider } from "cashscript";
import {
  binToHex,
  decodeTransaction,
  encodeTransaction,
  hash256,
  hashTransactionUiOrder,
  hexToBin,
} from "@bitauth/libauth";
import artifact from 'contracts/artifacts/token-subscription.artifact.js';
import { MODE, SEED, decodeCommitment, reverseCategory } from 'shared';
import {
  COVENANT_SATS,
  buildCarrier,
  buildCreation,
  p2sh32Address,
  stateCategoryFromCarrier,
  validateCreationInvariants,
  type CreationUtxo,
} from '../src/creation.js';

const SUPPORTER_PKH = '11'.repeat(20);
const SUPPORTEE_PKH = '22'.repeat(20);
const SERVICE_PKH = '33'.repeat(20);
const SUPPORTER_LOCK = '76a914' + SUPPORTER_PKH + '88ac';
const FUNDS_CAT = 'ab'.repeat(32); // display order
const CARRIER_TXID = 'cd'.repeat(32); // display order

const utxo = (over: Partial<CreationUtxo> = {}): CreationUtxo => ({
  txid: 'ef'.repeat(32),
  vout: 0,
  satoshis: 100_000n,
  lockingBytecode: SUPPORTER_LOCK,
  ...over,
});

describe('buildCarrier', () => {
  it('pays the carrier as output 0 and returns change', () => {
    const plan = buildCarrier({
      inputs: [utxo({ satoshis: 100_000n })],
      carrierLockingBytecode: SUPPORTER_LOCK,
      changeLockingBytecode: SUPPORTER_LOCK,
      carrierSatoshis: COVENANT_SATS,
    });
    const tx = plan.transaction;
    expect(tx.outputs).toHaveLength(2);
    expect(tx.outputs[0]!.valueSatoshis).toBe(COVENANT_SATS);
    expect(binToHex(tx.outputs[0]!.lockingBytecode)).toBe(SUPPORTER_LOCK);
    expect(tx.inputs).toHaveLength(1);
    expect(plan.sourceOutputs).toHaveLength(1);
    // inputs == outputs + fee (fee is positive)
    const out = tx.outputs.reduce((t, o) => t + o.valueSatoshis, 0n);
    expect(out).toBeLessThan(100_000n);
  });

  it('rejects inputs that cannot cover the carrier + fee', () => {
    expect(() =>
      buildCarrier({
        inputs: [utxo({ satoshis: COVENANT_SATS })],
        carrierLockingBytecode: SUPPORTER_LOCK,
        changeLockingBytecode: SUPPORTER_LOCK,
      }),
    ).toThrow(/cover/);
  });
});

describe('stateCategoryFromCarrier', () => {
  it('returns the txid of the signed carrier bytes', () => {
    const plan = buildCarrier({
      inputs: [utxo()],
      carrierLockingBytecode: SUPPORTER_LOCK,
      changeLockingBytecode: SUPPORTER_LOCK,
    });
    // Simulate a signed carrier: any unlocking bytecode changes the txid, which is
    // exactly the point of deriving the category from the *signed* bytes.
    const signed = {
      ...plan.transaction,
      inputs: plan.transaction.inputs.map((input) => ({
        ...input,
        unlockingBytecode: new Uint8Array([0x51]),
      })),
    };
    const signedHex = binToHex(encodeTransaction(signed));
    const category = stateCategoryFromCarrier(signedHex);
    // `hashTransactionUiOrder` returns the txid in UI (display) byte order.
    const txidBytes = hashTransactionUiOrder(hexToBin(signedHex));
    const reversed = Uint8Array.from([...txidBytes].reverse());
    expect(category).toBe(binToHex(txidBytes));
    // The display txid is the byte-reverse of the raw double-SHA256.
    expect(binToHex(hash256(hexToBin(signedHex)))).toBe(binToHex(reversed));
  });
});

describe('buildCreation', () => {
  const terms = {
    supporterPkh: SUPPORTER_PKH,
    supporteePkh: SUPPORTEE_PKH,
    servicePkh: SERVICE_PKH,
    amount: 1000n,
    period: 30 * 86_400,
    mode: MODE.B,
    fundsCategory: FUNDS_CAT,
    now: 1_700_000_000,
  } as const;

  const fundsInput = utxo({
    txid: '99'.repeat(32),
    satoshis: 10_000n,
    token: { category: FUNDS_CAT, amount: 5000n },
  });

  it('mints one mutable state NFT and a co-created escrow ≥ amount + seed', () => {
    const built = buildCreation({
      terms,
      stateCategory: CARRIER_TXID,
      carrier: {
        txid: CARRIER_TXID,
        vout: 0,
        satoshis: COVENANT_SATS,
        lockingBytecode: SUPPORTER_LOCK,
      },
      fundsInputs: [fundsInput],
      changeLockingBytecode: SUPPORTER_LOCK,
    });

    const stateOut = built.transaction.outputs[0]!;
    expect(binToHex(stateOut.token!.category)).toBe(CARRIER_TXID);
    expect(stateOut.token!.nft!.capability).toBe('mutable');
    expect(binToHex(stateOut.lockingBytecode)).toBe(built.covenantLockingBytecode);

    const escrowOut = built.transaction.outputs[1]!;
    expect(binToHex(escrowOut.token!.category)).toBe(FUNDS_CAT);
    expect(escrowOut.token!.amount).toBe(1000n + SEED);
    expect(binToHex(escrowOut.lockingBytecode)).toBe(built.covenantLockingBytecode);

    // Token change + BCH change.
    expect(built.transaction.outputs).toHaveLength(4);
    expect(built.transaction.outputs[2]!.token!.amount).toBe(5000n - (1000n + SEED));

    // Input 0 is the carrier (the genesis input).
    expect(binToHex(built.transaction.inputs[0]!.outpointTransactionHash)).toBe(
      CARRIER_TXID,
    );
    expect(built.transaction.inputs[0]!.outpointIndex).toBe(0);
  });

  it('derives the covenant address exactly like CashScript', () => {
    const built = buildCreation({
      terms,
      stateCategory: CARRIER_TXID,
      carrier: {
        txid: CARRIER_TXID,
        vout: 0,
        satoshis: COVENANT_SATS,
        lockingBytecode: SUPPORTER_LOCK,
      },
      fundsInputs: [fundsInput],
      changeLockingBytecode: SUPPORTER_LOCK,
    });
    const contract = new Contract(
      artifact,
      [reverseCategory(CARRIER_TXID)],
      { provider: new MockNetworkProvider({ vmTarget: 'BCH_2026_05' }) },
    );
    expect(contract.lockingBytecode).toBe(built.covenantLockingBytecode);
    expect(built.covenantAddress).toBe(
      p2sh32Address(built.covenantLockingBytecode, 'bitcoincash'),
    );
  });

  it('writes the initial commitment with the creation clock and promoted terms', () => {
    const built = buildCreation({
      terms,
      stateCategory: CARRIER_TXID,
      carrier: {
        txid: CARRIER_TXID,
        vout: 0,
        satoshis: COVENANT_SATS,
        lockingBytecode: SUPPORTER_LOCK,
      },
      fundsInputs: [fundsInput],
      changeLockingBytecode: SUPPORTER_LOCK,
    });
    const state = decodeCommitment(built.commitment);
    expect(state.amount).toBe(1000n);
    expect(state.amountNext).toBe(1000n);
    expect(state.period).toBe(30 * 86_400);
    expect(state.periodNext).toBe(30 * 86_400);
    expect(state.mode).toBe(MODE.B);
    expect(state.lastPeriodTime).toBe(terms.now);
    expect(binToHex(state.fundsCategory)).toBe(reverseCategory(FUNDS_CAT));
  });

  it('mode A anchors one period in the past', () => {
    const built = buildCreation({
      terms: { ...terms, mode: MODE.A },
      stateCategory: CARRIER_TXID,
      carrier: {
        txid: CARRIER_TXID,
        vout: 0,
        satoshis: COVENANT_SATS,
        lockingBytecode: SUPPORTER_LOCK,
      },
      fundsInputs: [fundsInput],
      changeLockingBytecode: SUPPORTER_LOCK,
    });
    expect(built.state.lastPeriodTime).toBe(terms.now - terms.period);
  });

  it('rejects an underfunded escrow', () => {
    expect(() =>
      buildCreation({
        terms,
        stateCategory: CARRIER_TXID,
        carrier: {
          txid: CARRIER_TXID,
          vout: 0,
          satoshis: COVENANT_SATS,
          lockingBytecode: SUPPORTER_LOCK,
        },
        fundsInputs: [
          utxo({
            satoshis: 2000n,
            token: { category: FUNDS_CAT, amount: 500n },
          }),
        ],
        changeLockingBytecode: SUPPORTER_LOCK,
      }),
    ).toThrow(/amount \+ seed/);
  });

  it('rejects an output set that violates the state invariants', () => {
    const built = buildCreation({
      terms,
      stateCategory: CARRIER_TXID,
      carrier: {
        txid: CARRIER_TXID,
        vout: 0,
        satoshis: COVENANT_SATS,
        lockingBytecode: SUPPORTER_LOCK,
      },
      fundsInputs: [fundsInput],
      changeLockingBytecode: SUPPORTER_LOCK,
    });
    const broken = {
      ...built,
      transaction: {
        ...built.transaction,
        outputs: built.transaction.outputs.map((output, index) =>
          index === 0
            ? { ...output, token: { ...output.token!, nft: undefined } }
            : output,
        ),
      },
    };
    expect(() => validateCreationInvariants(broken)).toThrow(/mutable/);
  });

  it('round-trips through libauth encoding', () => {
    const built = buildCreation({
      terms,
      stateCategory: CARRIER_TXID,
      carrier: {
        txid: CARRIER_TXID,
        vout: 0,
        satoshis: COVENANT_SATS,
        lockingBytecode: SUPPORTER_LOCK,
      },
      fundsInputs: [fundsInput],
      changeLockingBytecode: SUPPORTER_LOCK,
    });
    const decoded = decodeTransaction(encodeTransaction(built.transaction));
    expect(typeof decoded).not.toBe('string');
    if (typeof decoded !== 'string') {
      expect(decoded.outputs).toHaveLength(built.transaction.outputs.length);
      expect(binToHex(decoded.outputs[0]!.token!.nft!.commitment)).toBe(
        binToHex(built.commitment),
      );
    }
  });
});
