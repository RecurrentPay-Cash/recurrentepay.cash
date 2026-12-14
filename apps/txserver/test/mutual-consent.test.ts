/**
 * Mutual-consent relay tests (Slice 7, task 8.17; spec § Mutual-consent relay
 * (modify / migrate)).
 *
 * `modify`/`migrate` require both parties present in one tx. The relay stores a
 * proposal, not raw bytes; the **app** builds the mutual tx itself (the `appBuilt`
 * helper drives the shared builder, exactly as `apps/web` does) against the live
 * outpoints, and `broadcast` relays the signed tx.
 *
 * **The relay holds no key and never builds or exports a tx** (there is no
 * `prepare`). Each party signs their own presence input **client-side** (the
 * `signPrepared` helper in `client-signer.ts` models the wallet) and `broadcast`
 * relays the signed tx. The tests drive the full no-key path against a
 * `MockNetworkProvider` seeded with the covenant's UTXOs, so the signed tx is
 * validated against the real contract bytecode.
 */
import { DataSource } from 'typeorm';
import { binToHex, decodeTransaction, hexToBin } from '@bitauth/libauth';
import { MockNetworkProvider, SignatureTemplate, utils } from 'cashscript';
import artifact from 'contracts/artifacts/token-subscription.artifact.js';
import {
  covenantLockingBytecode,
  decodeCommitment,
  encodeCommitment,
  oracle,
  reverseCategory,
} from 'shared';
import { Subscription } from '../src/db/subscription.entity.js';
import { Account } from '../src/db/account.entity.js';
import { Notification } from '../src/db/notification.entity.js';
import { WebhookEndpoint } from '../src/db/webhook-endpoint.entity.js';
import { MutualConsentProposal } from '../src/db/mutual-consent-proposal.entity.js';
import { SubscriptionRepository } from '../src/subscription/subscription.repository.js';
import { AccountRepository } from '../src/offchain/account.repository.js';
import { NotificationRepository } from '../src/notifications/notification.repository.js';
import { WebhookEndpointRepository } from '../src/notifications/webhook-endpoint.repository.js';
import { NotificationService } from '../src/notifications/notification.service.js';
import { MutualConsentProposalRepository } from '../src/relay/mutual-consent-proposal.repository.js';
import { MutualConsentService } from '../src/relay/mutual-consent.service.js';
import type { CounterpartyInput, NewAssetInput } from '../src/relay/mutual-consent-builder.js';
import { signPrepared } from './client-signer.js';
import { DAY, FUNDS_CAT, STATE_CAT, T, makeState } from './fixtures.js';
import {
  buildAction,
  covenantLock,
  oracleCovenantLock,
  planMigrate,
  planModify,
  planOracleModify,
  readCovenant,
  readOracleCovenant,
  type SpendInput,
} from 'shared';

const { hash160 } = utils;
const CO_TXID = 'a1'.repeat(32);
const INIT_TXID = 'b2'.repeat(32);
const CP_TXID = 'c3'.repeat(32);
const COVENANT_LOCK = covenantLockingBytecode(reverseCategory(STATE_CAT), artifact.bytecode);

/**
 * The parties' wallets. The commitment's pkhs must be `hash160(pubkey)` of a key
 * the **client** signs with, so the P2PKH presence inputs are real spendable
 * UTXOs (the covenant's `isPresent` is a locking-bytecode check, but the input's
 * own P2PKH spend rule still needs a matching signature — see the builder
 * docstring). The relay never sees these keys.
 */
const SUPPORTER_KEY = new Uint8Array(32).fill(0x11);
const SUPPORTEE_KEY = new Uint8Array(32).fill(0x22);
const SUPPORTER_PKH = binToHex(hash160(new SignatureTemplate(SUPPORTER_KEY).publicKey));
const SUPPORTEE_PKH = binToHex(hash160(new SignatureTemplate(SUPPORTEE_KEY).publicKey));

/** A P2PKH lock for a pkh. */
const p2pkh = (pkh: string): string => '76a914' + pkh + '88ac';

/**
 * A presence input the API supplies (a P2PKH UTXO the party controls).
 *
 * **No private key**: the covenant's `isPresent` only reads the locking bytecode,
 * so the relay assembles an unsigned placeholder presence input. The party signs
 * client-side in production.
 */
function presenceInput(txid: string, pkh: string): CounterpartyInput {
  return {
    txid,
    vout: 0,
    satoshis: 1_000_000n,
    lockingBytecode: p2pkh(pkh),
  };
}

/** A new-asset funding input for `migrate` (a token UTXO of the new category). */
function newAssetInput(
  txid: string,
  pkh: string,
  category: string,
  amount: bigint,
): NewAssetInput {
  return {
    txid,
    vout: 0,
    satoshis: 20_000n,
    lockingBytecode: p2pkh(pkh),
    category,
    amount,
  };
}

/**
 * Build the two-signature tx exactly as the app does (`shared`: readCovenant →
 * plan → buildAction), with both parties' presence inputs, then sign it
 * client-side. The relay never sees this unsigned tx.
 */
async function appBuilt(
  sub: Subscription,
  provider: MockNetworkProvider,
  kind: 'modify' | 'migrate',
  asset: 'token' | 'oracle',
  terms: {
    amountNext?: string;
    periodNext?: number;
    newFundsCategory?: string;
    newAmount?: string;
    newAmountNext?: string;
  },
  options: { newAssetInputs?: SpendInput[] } = {},
): Promise<ReturnType<typeof buildAction>> {
  const lock = asset === 'oracle' ? oracleCovenantLock(STATE_CAT) : sub.covenantAddress();
  const utxos = (await provider.getUtxosForLockingBytecode(lock)).map((u) => ({
    ...u,
    lockingBytecode: lock,
  }));
  const view = asset === 'oracle' ? readOracleCovenant(utxos, STATE_CAT) : readCovenant(utxos, STATE_CAT);
  const now = T + 60;
  const plan =
    kind === 'modify'
      ? // The oracle and token `modify` share the term args; the token "view" is
        // only needed for the asset that was read, so dispatch on the asset.
        (asset === 'oracle' ? planOracleModify : planModify)(view as never, now, {
          amountNext: BigInt(terms.amountNext ?? '0'),
          periodNext: terms.periodNext ?? 0,
        })
      : planMigrate(
          view as never,
          now,
          {
            newFundsCategory: terms.newFundsCategory ?? '',
            newAmount: BigInt(terms.newAmount ?? '0'),
            newAmountNext: BigInt(terms.newAmountNext ?? '0'),
          },
          options.newAssetInputs ?? [],
        );
  const presence: SpendInput[] = [
    presenceInput(INIT_TXID, binToHex(view.state.supporterPkh)),
    presenceInput(CP_TXID, binToHex(view.state.supporteePkh)),
  ];
  return buildAction({
    plan,
    stateCategory: STATE_CAT,
    asset,
    provider,
    inputs: [...(options.newAssetInputs ?? []), ...presence],
  });
}

describe('MutualConsentService', () => {
  let dataSource: DataSource;
  let provider: MockNetworkProvider;
  let relay: MutualConsentService;
  let subscriptions: SubscriptionRepository;

  beforeEach(async () => {
    dataSource = new DataSource({
      type: 'better-sqlite3',
      database: ':memory:',
      entities: [Subscription, Account, Notification, WebhookEndpoint, MutualConsentProposal],
      synchronize: true,
    });
    await dataSource.initialize();
    provider = new MockNetworkProvider({ vmTarget: 'BCH_2026_05' });
    subscriptions = new SubscriptionRepository(dataSource.getRepository(Subscription));
    const accounts = new AccountRepository(dataSource.getRepository(Account));
    const notifications = new NotificationService(
      new NotificationRepository(dataSource.getRepository(Notification)),
      new WebhookEndpointRepository(dataSource.getRepository(WebhookEndpoint)),
      async () => ({ ok: true, status: 200 }),
      { maxAttempts: 1, baseDelayMs: 0, sleep: async () => undefined },
    );
    relay = new MutualConsentService(
      provider,
      new MutualConsentProposalRepository(dataSource.getRepository(MutualConsentProposal)),
      subscriptions,
      accounts,
      notifications,
      { expirySeconds: 24 * 60 * 60 },
    );
  });

  afterEach(async () => {
    await dataSource.destroy();
  });

  /** Seed the covenant UTXOs + both parties' presence inputs. */
  function seedChain(escrow: bigint, state = makeState()): void {
    provider.addUtxo(COVENANT_LOCK, {
      txid: CO_TXID,
      vout: 1,
      satoshis: 20_000n,
      token: {
        category: STATE_CAT,
        amount: 0n,
        nft: { capability: 'mutable', commitment: binToHex(encodeCommitment(state)) },
      },
    });
    provider.addUtxo(COVENANT_LOCK, {
      txid: CO_TXID,
      vout: 0,
      satoshis: 20_000n,
      token: { category: FUNDS_CAT, amount: escrow },
    });
    provider.addUtxo(p2pkh(binToHex(state.supporterPkh)), {
      txid: INIT_TXID,
      vout: 0,
      satoshis: 1_000_000n,
    });
    provider.addUtxo(p2pkh(binToHex(state.supporteePkh)), {
      txid: CP_TXID,
      vout: 0,
      satoshis: 1_000_000n,
    });
  }

  async function track(over: Partial<Parameters<SubscriptionRepository['upsert']>[0]> = {}) {
    const state = makeState({
      supporterPkh: hexToBin(SUPPORTER_PKH),
      supporteePkh: hexToBin(SUPPORTEE_PKH),
    });
    return subscriptions.upsert({
      stateCategory: STATE_CAT,
      stateOutpoint: 'co:1',
      escrowOutpoint: 'co:0',
      assetType: 'token',
      fundsCategory: FUNDS_CAT,
      mode: state.mode,
      supporterPkh: SUPPORTER_PKH,
      supporteePkh: SUPPORTEE_PKH,
      servicePkh: binToHex(state.servicePkh),
      amount: state.amount,
      amountNext: state.amountNext,
      period: state.period,
      periodNext: state.periodNext,
      lastPeriodTime: state.lastPeriodTime,
      escrowBalance: 101n,
      status: 'active',
      nextPaymentAt: state.lastPeriodTime + state.period,
      ...over,
    });
  }

  it('stores a pending proposal with a 24h expiry and notifies the counterparty', async () => {
    const sub = await track();

    const view = await relay.propose({
      subscription: sub,
      callerPkh: SUPPORTER_PKH,
      kind: 'modify',
      terms: { amountNext: '20', periodNext: DAY },
      now: T,
    });

    expect(view.status).toBe('pending');
    expect(view.expiresAt).toBe(T + 24 * 60 * 60);

    const rows = await dataSource.getRepository(MutualConsentProposal).find();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.kind).toBe('modify');

    // The counterparty notification is persisted (persist-before-deliver).
    const notes = await dataSource.getRepository(Notification).find();
    expect(notes.some((n) => n.type === 'proposal_created')).toBe(true);
  });

  it('client-built (app) modify → broadcast: the two-signature tx is VM-accepted, relay holds no key', async () => {
    const sub = await track();
    const view = await relay.propose({
      subscription: sub,
      callerPkh: SUPPORTER_PKH,
      kind: 'modify',
      terms: { amountNext: '20', periodNext: DAY },
      now: T,
    });
    seedChain(101n, makeState({
      supporterPkh: hexToBin(SUPPORTER_PKH),
      supporteePkh: hexToBin(SUPPORTEE_PKH),
    }));

    // The app builds the tx itself (shared builder): both parties' presence inputs.
    const built = await appBuilt(sub, provider, 'modify', 'token', { amountNext: '20', periodNext: DAY });
    expect(built.signableInputs).toHaveLength(2);
    expect(built.signableInputs.map((s) => s.lockingBytecode)).toEqual(
      expect.arrayContaining([p2pkh(SUPPORTER_PKH), p2pkh(SUPPORTEE_PKH)]),
    );

    // Each party signs client-side (keys live only in the test; the relay sees neither).
    const signedHex = signPrepared(built.unsignedHex, built.signableInputs, {
      [p2pkh(SUPPORTER_PKH)]: SUPPORTER_KEY,
      [p2pkh(SUPPORTEE_PKH)]: SUPPORTEE_KEY,
    });

    const result = await relay.broadcast({
      proposalId: view.id,
      callerPkh: SUPPORTEE_PKH,
      signedHex,
      now: T + 60,
    });

    expect(result.status).toBe('broadcast');
    expect(result.txid).toMatch(/^[0-9a-f]{64}$/);

    // The mock provider runs the tx against the covenant's real bytecode: a bad
    // output layout / missing presence input / unsigned input throws here.
    await expect(provider.sendRawTransaction(signedHex)).resolves.toBe(result.txid);

    // The modified terms landed on-chain.
    const decoded = decodeTransaction(hexToBin(signedHex));
    if (typeof decoded === 'string') throw new Error(decoded);
    const stateOut = decoded.outputs.find(
      (o) => o.token?.nft !== undefined && binToHex(o.token.category) === STATE_CAT,
    );
    expect(stateOut).toBeDefined();
    const next = decodeCommitment(stateOut!.token!.nft!.commitment);
    expect(next.amountNext).toBe(20n);
    expect(next.periodNext).toBe(DAY);
  });

  it('client-built (app) migrate → broadcast: the swap tx (with funding input) is VM-accepted', async () => {
    const NEW_CAT = 'aabbccdd'.repeat(8);
    const FUND_TXID = 'd4'.repeat(32);
    const sub = await track();
    const view = await relay.propose({
      subscription: sub,
      callerPkh: SUPPORTER_PKH,
      kind: 'migrate',
      terms: { newFundsCategory: NEW_CAT, newAmount: '10', newAmountNext: '10' },
      now: T,
    });
    seedChain(101n, makeState({
      supporterPkh: hexToBin(SUPPORTER_PKH),
      supporteePkh: hexToBin(SUPPORTEE_PKH),
    }));
    // The app's wallet holds the new-asset funding UTXO; it is an input so the
    // new-category escrow output is not an implicit mint (`newEscrow = 20`).
    provider.addUtxo(p2pkh(SUPPORTER_PKH), {
      txid: FUND_TXID,
      vout: 0,
      satoshis: 20_000n,
      token: { category: NEW_CAT, amount: 20n },
    });

    const built = await appBuilt(
      sub,
      provider,
      'migrate',
      'token',
      { newFundsCategory: NEW_CAT, newAmount: '10', newAmountNext: '10' },
      {
        newAssetInputs: [
          {
            txid: FUND_TXID,
            vout: 0,
            satoshis: 20_000n,
            lockingBytecode: p2pkh(SUPPORTER_PKH),
            token: { category: NEW_CAT, amount: 20n },
          },
        ],
      },
    );

    // Three signable inputs: the funding input + both presence inputs (all P2PKH).
    expect(built.signableInputs).toHaveLength(3);
    expect(built.signableInputs.map((s) => s.lockingBytecode)).toEqual(
      expect.arrayContaining([
        p2pkh(SUPPORTER_PKH),
        p2pkh(SUPPORTEE_PKH),
      ]),
    );

    const signedHex = signPrepared(built.unsignedHex, built.signableInputs, {
      [p2pkh(SUPPORTER_PKH)]: SUPPORTER_KEY,
      [p2pkh(SUPPORTEE_PKH)]: SUPPORTEE_KEY,
    });

    const result = await relay.broadcast({
      proposalId: view.id,
      callerPkh: SUPPORTEE_PKH,
      signedHex,
      now: T + 60,
    });
    expect(result.status).toBe('broadcast');

    // The mock provider runs the tx against the covenant's real bytecode.
    await expect(provider.sendRawTransaction(signedHex)).resolves.toBe(result.txid);

    // The rebuilt state output carries the NEW funds category.
    const decodedSigned = decodeTransaction(hexToBin(signedHex));
    if (typeof decodedSigned === 'string') throw new Error(decodedSigned);
    const stateOut = decodedSigned.outputs.find(
      (o) => o.token?.nft !== undefined && binToHex(o.token.category) === STATE_CAT,
    );
    expect(stateOut).toBeDefined();
    const next = decodeCommitment(stateOut!.token!.nft!.commitment);
    expect(binToHex(next.fundsCategory)).toBe(reverseCategory(NEW_CAT));
  });

  it('broadcast rejects a tampered/unsigned hex and leaves the proposal pending', async () => {
    const sub = await track();
    const view = await relay.propose({
      subscription: sub,
      callerPkh: SUPPORTER_PKH,
      kind: 'modify',
      terms: { amountNext: '20', periodNext: DAY },
      now: T,
    });
    seedChain(101n, makeState({
      supporterPkh: hexToBin(SUPPORTER_PKH),
      supporteePkh: hexToBin(SUPPORTEE_PKH),
    }));

    const built = await appBuilt(sub, provider, 'modify', 'token', { amountNext: '20', periodNext: DAY });

    // The unsigned template: the VM rejects it (empty stack on the P2PKH inputs).
    await expect(
      relay.broadcast({
        proposalId: view.id,
        callerPkh: SUPPORTEE_PKH,
        signedHex: built.unsignedHex,
        now: T + 60,
      }),
    ).rejects.toThrow();

    const rows = await dataSource.getRepository(MutualConsentProposal).find();
    expect(rows[0]!.status).toBe('pending');
  });

  it('broadcast rejects a tx that does not spend the current state outpoint (intervening spend)', async () => {
    const sub = await track();
    const view = await relay.propose({
      subscription: sub,
      callerPkh: SUPPORTER_PKH,
      kind: 'modify',
      terms: { amountNext: '20', periodNext: DAY },
      now: T,
    });
    seedChain(101n, makeState({
      supporterPkh: hexToBin(SUPPORTER_PKH),
      supporteePkh: hexToBin(SUPPORTEE_PKH),
    }));

    const built = await appBuilt(sub, provider, 'modify', 'token', { amountNext: '20', periodNext: DAY });
    const signedHex = signPrepared(built.unsignedHex, built.signableInputs, {
      [p2pkh(SUPPORTER_PKH)]: SUPPORTER_KEY,
      [p2pkh(SUPPORTEE_PKH)]: SUPPORTEE_KEY,
    });

    // An intervening spend moved the covenant's state outpoint: a new state UTXO
    // now sits at a different outpoint, so the prepared tx is stale.
    provider.reset();
    provider.addUtxo(COVENANT_LOCK, {
      txid: 'ee'.repeat(32),
      vout: 1,
      satoshis: 20_000n,
      token: {
        category: STATE_CAT,
        amount: 0n,
        nft: {
          capability: 'mutable',
          commitment: binToHex(encodeCommitment(makeState({
            supporterPkh: hexToBin(SUPPORTER_PKH),
            supporteePkh: hexToBin(SUPPORTEE_PKH),
          }))),
        },
      },
    });
    provider.addUtxo(COVENANT_LOCK, {
      txid: 'ee'.repeat(32),
      vout: 0,
      satoshis: 20_000n,
      token: { category: FUNDS_CAT, amount: 101n },
    });

    await expect(
      relay.broadcast({
        proposalId: view.id,
        callerPkh: SUPPORTEE_PKH,
        signedHex,
        now: T + 60,
      }),
    ).rejects.toThrow(/current state outpoint/i);

    const rows = await dataSource.getRepository(MutualConsentProposal).find();
    expect(rows[0]!.status).toBe('pending');
  });

  it('a proposal on a terminated subscription still relays a client-signed tx to a void state (rejected)', async () => {
    const sub = await track();
    const view = await relay.propose({
      subscription: sub,
      callerPkh: SUPPORTER_PKH,
      kind: 'modify',
      terms: { amountNext: '20', periodNext: DAY },
      now: T,
    });
    // The sub is canceled: its state outpoint is gone.
    await subscriptions.upsert({
      stateCategory: STATE_CAT,
      stateOutpoint: null,
      escrowOutpoint: null,
      assetType: 'token',
      fundsCategory: FUNDS_CAT,
      mode: 1,
      supporterPkh: SUPPORTER_PKH,
      supporteePkh: SUPPORTEE_PKH,
      servicePkh: binToHex(makeState().servicePkh),
      amount: 10n,
      amountNext: 10n,
      period: DAY,
      periodNext: DAY,
      lastPeriodTime: T,
      escrowBalance: 0n,
      status: 'canceled',
      nextPaymentAt: null,
    });

    // A terminated sub has no live covenant UTXO, so the broadcast cannot spend
    // the current state outpoint and the proposal is voided.
    await expect(
      relay.broadcast({
        proposalId: view.id,
        callerPkh: SUPPORTEE_PKH,
        signedHex: '01',
        now: T + 60,
      }),
    ).rejects.toThrow(/no live state UTXO/i);

    const rows = await dataSource.getRepository(MutualConsentProposal).find();
    expect(rows[0]!.status).toBe('void');
  });

  it('revokes a pending proposal before signing', async () => {
    const sub = await track();
    const view = await relay.propose({
      subscription: sub,
      callerPkh: SUPPORTER_PKH,
      kind: 'modify',
      terms: { amountNext: '20', periodNext: DAY },
      now: T,
    });

    const revoked = await relay.revoke(view.id, SUPPORTER_PKH, T + 10);
    expect(revoked.status).toBe('revoked');

    const rows = await dataSource.getRepository(MutualConsentProposal).find();
    expect(rows[0]!.status).toBe('revoked');
  });

  it('expires a proposal past its window and notifies the counterparty', async () => {
    const sub = await track();
    const view = await relay.propose({
      subscription: sub,
      callerPkh: SUPPORTER_PKH,
      kind: 'modify',
      terms: { amountNext: '20', periodNext: DAY },
      now: T,
    });
    seedChain(101n);

    await relay.expire(view.id, T + 24 * 60 * 60 + 1);

    const rows = await dataSource.getRepository(MutualConsentProposal).find();
    expect(rows[0]!.status).toBe('expired');
    const notes = await dataSource.getRepository(Notification).find();
    expect(notes.some((n) => n.type === 'proposal_expired')).toBe(true);
  });

  it('refuses an oracle migrate (handled by OracleActionsService)', async () => {
    const sub = await track({ assetType: 'oracle' });
    await expect(
      relay.propose({
        subscription: sub,
        callerPkh: SUPPORTER_PKH,
        kind: 'migrate',
        terms: { newFundsCategory: 'aa'.repeat(32), newAmount: '10', newAmountNext: '10' },
        now: T,
      }),
    ).rejects.toThrow(/OracleActionsService/i);
  });

  it('builds an oracle modify against the oracle artifact (VM-accepted)', async () => {
    // An oracle (BCH) sub is a single UTXO (state NFT + sats). The builder must
    // pick the oracle artifact — a token-script tx would be rejected by the
    // oracle covenant. The oracle `modify(newAmountNext, newPeriodNext)` matches
    // the token signature, but the layout is a single state output.
    const ORACLE_ARTIFACT = (await import('contracts/artifacts/oracle-subscription.artifact.js'))
      .default;
    const oracleLock = covenantLockingBytecode(reverseCategory(STATE_CAT), ORACLE_ARTIFACT.bytecode);
    const oracleState = {
      supporterPkh: hexToBin(SUPPORTER_PKH),
      supporteePkh: hexToBin(SUPPORTEE_PKH),
      servicePkh: makeState().servicePkh,
      amount: 10n,
      amountNext: 10n,
      period: DAY,
      periodNext: DAY,
      lastPeriodTime: T,
      mode: 1 as const,
      oraclePkHash: new Uint8Array(20).fill(0x55),
      lastRate: 50_000,
    };

    const sub = await track({
      assetType: 'oracle',
      fundsCategory: '',
      escrowOutpoint: null,
    });
    // The row's covenantAddress must resolve the oracle lock.
    (sub as unknown as { covenantAddress: () => string }).covenantAddress = () => oracleLock;

    const view = await relay.propose({
      subscription: sub,
      callerPkh: SUPPORTER_PKH,
      kind: 'modify',
      terms: { amountNext: '20', periodNext: DAY },
      now: T,
    });

    // Seed the oracle covenant's single UTXO + both presence inputs.
    provider.reset();
    provider.addUtxo(oracleLock, {
      txid: CO_TXID,
      vout: 0,
      satoshis: 21_000n,
      token: {
        category: STATE_CAT,
        amount: 0n,
        nft: { capability: 'mutable', commitment: binToHex(oracle.encodeCommitment(oracleState)) },
      },
    });
    provider.addUtxo(p2pkh(SUPPORTER_PKH), { txid: INIT_TXID, vout: 0, satoshis: 1_000_000n });
    provider.addUtxo(p2pkh(SUPPORTEE_PKH), { txid: CP_TXID, vout: 0, satoshis: 1_000_000n });

    // The app builds the oracle mutual tx itself (`asset: 'oracle'`, single UTXO).
    const built = await appBuilt(sub, provider, 'modify', 'oracle', {
      amountNext: '20',
      periodNext: DAY,
    });
    const signedHex = signPrepared(built.unsignedHex, built.signableInputs, {
      [p2pkh(SUPPORTER_PKH)]: SUPPORTER_KEY,
      [p2pkh(SUPPORTEE_PKH)]: SUPPORTEE_KEY,
    });

    const result = await relay.broadcast({
      proposalId: view.id,
      callerPkh: SUPPORTEE_PKH,
      signedHex,
      now: T + 60,
    });
    expect(result.status).toBe('broadcast');

    // The mock provider runs the tx against the oracle covenant's real bytecode.
    await expect(provider.sendRawTransaction(signedHex)).resolves.toBe(result.txid);

    const decoded = decodeTransaction(hexToBin(signedHex));
    if (typeof decoded === 'string') throw new Error(decoded);
    const stateOut = decoded.outputs.find(
      (o) => o.token?.nft !== undefined && binToHex(o.token.category) === STATE_CAT,
    );
    expect(stateOut).toBeDefined();
    const next = oracle.decodeCommitment(stateOut!.token!.nft!.commitment);
    expect(next.amountNext).toBe(20n);
    expect(next.periodNext).toBe(DAY);
  });

  it('expireDue expires every pending proposal past its window and notifies', async () => {
    const sub = await track();
    await relay.propose({
      subscription: sub,
      callerPkh: SUPPORTER_PKH,
      kind: 'modify',
      terms: { amountNext: '20', periodNext: DAY },
      now: T,
    });

    const expired = await relay.expireDue(T + 24 * 60 * 60 + 1);
    expect(expired).toBe(1);

    const rows = await dataSource.getRepository(MutualConsentProposal).find();
    expect(rows[0]!.status).toBe('expired');
    const notes = await dataSource.getRepository(Notification).find();
    expect(notes.some((n) => n.type === 'proposal_expired')).toBe(true);
  });

  it('emits config-change notifications for propose and broadcast', async () => {
    const sub = await track();
    const view = await relay.propose({
      subscription: sub,
      callerPkh: SUPPORTER_PKH,
      kind: 'modify',
      terms: { amountNext: '20', periodNext: DAY },
      now: T,
    });
    seedChain(101n, makeState({
      supporterPkh: hexToBin(SUPPORTER_PKH),
      supporteePkh: hexToBin(SUPPORTEE_PKH),
    }));
    const built = await appBuilt(sub, provider, 'modify', 'token', { amountNext: '20', periodNext: DAY });
    const signedHex = signPrepared(built.unsignedHex, built.signableInputs, {
      [p2pkh(SUPPORTER_PKH)]: SUPPORTER_KEY,
      [p2pkh(SUPPORTEE_PKH)]: SUPPORTEE_KEY,
    });
    await relay.broadcast({
      proposalId: view.id,
      callerPkh: SUPPORTEE_PKH,
      signedHex,
      now: T + 60,
    });

    const notes = await dataSource.getRepository(Notification).find();
    const types = notes.map((n) => n.type);
    expect(types).toContain('proposal_created');
    expect(types).toContain('proposal_broadcast');
    // Every notification is persisted with a delivery timestamp (persist-before-deliver).
    expect(notes.every((n) => n.deliveredAt !== null)).toBe(true);
  });

  it('propose refuses a caller who is not the supporter or supportee', async () => {
    const sub = await track();
    await expect(
      relay.propose({
        subscription: sub,
        callerPkh: 'ff'.repeat(20),
        kind: 'modify',
        terms: { amountNext: '20', periodNext: DAY },
        now: T,
      }),
    ).rejects.toThrow(/only the supporter or supportee/i);
  });

  it('the app cannot build a migrate with no new-asset funding input (implicit mint refused)', async () => {
    const NEW_CAT = 'aabbccdd'.repeat(8);
    const sub = await track();
    await relay.propose({
      subscription: sub,
      callerPkh: SUPPORTER_PKH,
      kind: 'migrate',
      terms: { newFundsCategory: NEW_CAT, newAmount: '10', newAmountNext: '10' },
      now: T,
    });
    seedChain(101n, makeState({
      supporterPkh: hexToBin(SUPPORTER_PKH),
      supporteePkh: hexToBin(SUPPORTEE_PKH),
    }));

    // Without a funding input the new-category escrow would be an implicit mint;
    // the shared builder (which the app calls) refuses before building.
    await expect(
      appBuilt(sub, provider, 'migrate', 'token', {
        newFundsCategory: NEW_CAT,
        newAmount: '10',
        newAmountNext: '10',
      }),
    ).rejects.toThrow(/at least one new-asset funding input/i);
  });

  it('only the counterparty may broadcast; the initiator is rejected', async () => {
    const sub = await track();
    const view = await relay.propose({
      subscription: sub,
      callerPkh: SUPPORTER_PKH,
      kind: 'modify',
      terms: { amountNext: '20', periodNext: DAY },
      now: T,
    });
    seedChain(101n, makeState({
      supporterPkh: hexToBin(SUPPORTER_PKH),
      supporteePkh: hexToBin(SUPPORTEE_PKH),
    }));
    const built = await appBuilt(sub, provider, 'modify', 'token', { amountNext: '20', periodNext: DAY });

    // The initiator's path is `revoke`; they cannot relay the counterparty's tx.
    await expect(
      relay.broadcast({
        proposalId: view.id,
        callerPkh: SUPPORTER_PKH,
        signedHex: built.unsignedHex,
        now: T + 60,
      }),
    ).rejects.toThrow(/only the counterparty may broadcast/i);
  });

  it('only the initiator may revoke; the counterparty is rejected', async () => {
    const sub = await track();
    const view = await relay.propose({
      subscription: sub,
      callerPkh: SUPPORTER_PKH,
      kind: 'modify',
      terms: { amountNext: '20', periodNext: DAY },
      now: T,
    });

    await expect(relay.revoke(view.id, SUPPORTEE_PKH, T + 10)).rejects.toThrow(
      /only the initiator may revoke/i,
    );
  });
});
