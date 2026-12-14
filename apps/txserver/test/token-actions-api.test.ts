/**
 * Token-action HTTP route tests (spec § Withdraw, § Reactivate, § Stray-value
 * sweep — `fund` absorbs same-cat strays; § API for web app).
 *
 * Since `add-app-side-tx` the app builds these actions itself over Electrum
 * WebSocket; the txserver keeps only the **relay** routes (a client-signed tx is
 * verified then broadcast — never re-signed).
 *
 * Drives the `withdraw-token` / `reactivate-token` / `fund-token` broadcast
 * routes over supertest against a Nest app wiring the **real**
 * `SubscriptionsController` with a **real** `TokenActionsService` over a
 * `MockNetworkProvider`. The client build uses the shared builder
 * (`readCovenant` → `plan*` → `buildAction`), exactly like the web app.
 *
 * Coverage:
 *   1. Auth: unauthenticated → 401; a non-supporter → 404 (IDOR-safe).
 *   2. Broadcast relays a client-signed tx; an unsigned placeholder is rejected.
 *   3. fund is party-scoped and relays a client-signed top-up.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { binToHex, hexToBin, secp256k1, sha256 } from '@bitauth/libauth';
import { MockNetworkProvider, SignatureTemplate, utils } from 'cashscript';
import artifact from 'contracts/artifacts/token-subscription.artifact.js';
import {
  buildAction,
  covenantLock,
  covenantLockingBytecode,
  encodeCommitment,
  planFund,
  planReactivate,
  planWithdraw,
  readCovenant,
  reverseCategory,
  toInternalCategory,
  type SpendInput,
  type SubscriptionState,
  type UtxoLike,
} from 'shared';
import { Subscription } from '../src/db/subscription.entity.js';
import { AutoCancelPolicy } from '../src/db/auto-cancel-policy.entity.js';
import { Notification } from '../src/db/notification.entity.js';
import { WebhookEndpoint } from '../src/db/webhook-endpoint.entity.js';
import { Cancel } from '../src/db/cancel.entity.js';
import { ScheduledCancel } from '../src/db/scheduled-cancel.entity.js';
import { Account } from '../src/db/account.entity.js';
import { Channel } from '../src/db/channel.entity.js';
import { Plan } from '../src/db/plan.entity.js';
import { SubscriptionLink } from '../src/db/subscription-link.entity.js';
import { ChannelAutoCancelPolicy } from '../src/db/channel-auto-cancel-policy.entity.js';
import { NotificationRead } from '../src/db/notification-read.entity.js';
import { NotificationReadRepository } from '../src/notifications/notification-read.repository.js';
import { SubscriptionRepository } from '../src/subscription/subscription.repository.js';
import { TokenActionsService } from '../src/pull/token-actions.service.js';
import { OracleActionsService } from '../src/pull/oracle-actions.service.js';
import { PullRepository } from '../src/pull/pull.repository.js';
import { Pull } from '../src/db/pull.entity.js';
import { SubscriptionsController } from '../src/api/subscriptions.controller.js';
import { AuthController } from '../src/api/auth.controller.js';
import { ChallengeService } from '../src/auth/challenge.service.js';
import { SessionService } from '../src/auth/session.service.js';
import { AuthGuard } from '../src/auth/auth.guard.js';
import { AutoCancelPolicyRepository } from '../src/api/auto-cancel-policy.repository.js';
import { NotificationRepository } from '../src/notifications/notification.repository.js';
import { WebhookEndpointRepository } from '../src/notifications/webhook-endpoint.repository.js';
import { ScheduledCancelService } from '../src/cancel/scheduled-cancel.service.js';
import { CancelRepository } from '../src/cancel/cancel.repository.js';
import { CancelExecutorService } from '../src/cancel/cancel-executor.service.js';
import { OffchainService } from '../src/offchain/offchain.service.js';
import { AccountRepository } from '../src/offchain/account.repository.js';
import { ChannelRepository } from '../src/offchain/channel.repository.js';
import { PlanRepository } from '../src/offchain/plan.repository.js';
import { SubscriptionLinkRepository } from '../src/offchain/subscription-link.repository.js';
import { ChannelAutoCancelPolicyRepository } from '../src/offchain/channel-policy.repository.js';
import { DiscoveryService } from '../src/discovery/discovery.service.js';
import { signPrepared } from './client-signer.js';

const { hash160 } = utils;

const T = 1_764_000_000;
const DAY = 86_400;

const CO_TXID = 'a1'.repeat(32);
const SERVICE_TXID = 'b2'.repeat(32);
const SUPPORTER_TXID = 'c3'.repeat(32);
const SUPPORTEE_TXID = 'd4'.repeat(32);
const FUND_TXID = 'e5'.repeat(32);

const SERVICE_KEY = new Uint8Array(32).fill(0x33);
const SERVICE_PKH_HEX = binToHex(hash160(new SignatureTemplate(SERVICE_KEY).publicKey));
const SERVICE_LOCK = '76a914' + SERVICE_PKH_HEX + '88ac';

const SUPPORTER_KEY = new Uint8Array(32).fill(0x11);
const SUPPORTER_PKH = binToHex(hash160(new SignatureTemplate(SUPPORTER_KEY).publicKey));
const SUPPORTER_LOCK = '76a914' + SUPPORTER_PKH + '88ac';

const SUPPORTEE_KEY = new Uint8Array(32).fill(0x22);
const SUPPORTEE_PKH = binToHex(hash160(new SignatureTemplate(SUPPORTEE_KEY).publicKey));
const SUPPORTEE_LOCK = '76a914' + SUPPORTEE_PKH + '88ac';

const STRANGER_KEY = new Uint8Array(32).fill(0x44);
const STRANGER_PUBKEY = secp256k1.derivePublicKeyCompressed(STRANGER_KEY) as Uint8Array;
const STRANGER_PKH = binToHex(hash160(STRANGER_PUBKEY));

const STATE_CAT = '0123456789abcdef'.repeat(4);
const FUNDS_CAT = 'fedcba9876543210'.repeat(4);
const FUNDS_CAT_INTERNAL = Uint8Array.from(Buffer.from(reverseCategory(FUNDS_CAT), 'hex'));
const COVENANT_LOCK = covenantLockingBytecode(reverseCategory(STATE_CAT), artifact.bytecode);

const COVENANT_SATS = 20_000n;

function makeState(over: Partial<SubscriptionState> = {}): SubscriptionState {
  return {
    supporterPkh: hexToBin(SUPPORTER_PKH),
    supporteePkh: hexToBin(SUPPORTEE_PKH),
    servicePkh: hexToBin(SERVICE_PKH_HEX),
    amount: 10n,
    amountNext: 10n,
    period: DAY,
    periodNext: DAY,
    lastPeriodTime: T,
    mode: 1,
    fundsCategory: FUNDS_CAT_INTERNAL,
    ...over,
  };
}

function signChallenge(challenge: string, key: Uint8Array): string {
  const digest = sha256.hash(new TextEncoder().encode(challenge));
  return binToHex(secp256k1.signMessageHashSchnorr(key, digest) as Uint8Array);
}

describe('Token actions API', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let repository: SubscriptionRepository;
  let provider: MockNetworkProvider;
  let supporterToken: string;
  let supporteeToken: string;
  let strangerToken: string;
  let broadcastCount: number;

  async function sessionFor(pkh: string, pubkey: Uint8Array, key: Uint8Array): Promise<string> {
    const challengeRes = await request(app.getHttpServer())
      .post('/auth/challenge')
      .send({ pkh })
      .expect(201);
    const challenge = challengeRes.body.challenge as string;
    const sessionRes = await request(app.getHttpServer())
      .post('/auth/session')
      .send({ pkh, pubkey: binToHex(pubkey), challenge, signature: signChallenge(challenge, key) })
      .expect(201);
    return sessionRes.body.token as string;
  }

  function seedChain(state: SubscriptionState, escrow: bigint): void {
    provider.addUtxo(COVENANT_LOCK, {
      txid: CO_TXID,
      vout: 1,
      satoshis: COVENANT_SATS,
      token: {
        category: STATE_CAT,
        amount: 0n,
        nft: { capability: 'mutable', commitment: binToHex(encodeCommitment(state)) },
      },
    });
    provider.addUtxo(COVENANT_LOCK, {
      txid: CO_TXID,
      vout: 0,
      satoshis: COVENANT_SATS,
      token: { category: FUNDS_CAT, amount: escrow },
    });
    provider.addUtxo(SERVICE_LOCK, { txid: SERVICE_TXID, vout: 0, satoshis: 1_000_000n });
    provider.addUtxo(SUPPORTER_LOCK, { txid: SUPPORTER_TXID, vout: 0, satoshis: 1_000_000n });
    provider.addUtxo(SUPPORTEE_LOCK, { txid: SUPPORTEE_TXID, vout: 0, satoshis: 1_000_000n });
    provider.addUtxo(SUPPORTER_LOCK, {
      txid: FUND_TXID,
      vout: 0,
      satoshis: COVENANT_SATS,
      token: { category: FUNDS_CAT, amount: 50n },
    });
  }

  async function seedRow(): Promise<void> {
    const state = makeState();
    await repository.upsert({
      stateCategory: STATE_CAT,
      stateOutpoint: `${CO_TXID}:1`,
      escrowOutpoint: `${CO_TXID}:0`,
      assetType: 'token',
      fundsCategory: FUNDS_CAT,
      mode: state.mode,
      supporterPkh: SUPPORTER_PKH,
      supporteePkh: SUPPORTEE_PKH,
      servicePkh: SERVICE_PKH_HEX,
      amount: state.amount,
      amountNext: state.amountNext,
      period: state.period,
      periodNext: state.periodNext,
      lastPeriodTime: state.lastPeriodTime,
      escrowBalance: 101n,
      status: 'active',
      nextPaymentAt: state.lastPeriodTime + state.period,
    });
  }

  function supporterInput() {
    return { txid: SUPPORTER_TXID, vout: 0, satoshis: '1000000', lockingBytecode: SUPPORTER_LOCK };
  }
  function funderInput() {
    return {
      txid: FUND_TXID,
      vout: 0,
      satoshis: COVENANT_SATS.toString(),
      lockingBytecode: SUPPORTER_LOCK,
      category: FUNDS_CAT,
      amount: '50',
    };
  }

  /**
   * The covenant UTXOs the client reads (state NFT + co-created escrow), mapped
   * from the provider shape (`token: { category, amount, nft? }`) to `UtxoLike`.
   */
  async function covenantUtxos(): Promise<UtxoLike[]> {
    return (await provider.getUtxosForLockingBytecode(COVENANT_LOCK)).map((utxo) => ({
      txid: utxo.txid,
      vout: utxo.vout,
      satoshis: utxo.satoshis,
      lockingBytecode: COVENANT_LOCK,
      ...(utxo.token === undefined
        ? {}
        : {
            token: {
              category: utxo.token.category,
              amount: utxo.token.amount,
              ...(utxo.token.nft === undefined
                ? {}
                : {
                    nft: {
                      capability: utxo.token.nft.capability,
                      commitment: utxo.token.nft.commitment,
                    },
                  }),
            },
          }),
    }));
  }

  /**
   * Build a token action **client-side** (the app path): read the covenant over
   * Electrum, plan with the shared builder, build the unsigned tx (`buildAction`,
   * 1 sat/byte). Returns the unsigned hex + the wallet inputs to sign.
   */
  async function clientBuild(
    action: 'withdraw' | 'reactivate' | 'fund',
    options: { tokenInputs?: SpendInput[]; presence?: SpendInput } = {},
  ) {
    const view = readCovenant(await covenantUtxos(), STATE_CAT);
    const now = Math.floor(Date.now() / 1000);
    const tokenInputs = options.tokenInputs ?? [];
    const plan =
      action === 'withdraw'
        ? planWithdraw(view, now, tokenInputs)
        : action === 'reactivate'
          ? planReactivate(view, now, tokenInputs)
          : planFund(view, now, tokenInputs);
    const inputs = [...tokenInputs, ...(options.presence === undefined ? [] : [options.presence])];
    // The fee/change input: a plain BCH wallet UTXO (the supporter's), never a
    // token input — a token UTXO would not round-trip through the change output.
    const feeInput: SpendInput = {
      txid: SUPPORTER_TXID,
      vout: 0,
      satoshis: 1_000_000n,
      lockingBytecode: SUPPORTER_LOCK,
    };
    const built = buildAction({
      plan,
      stateCategory: STATE_CAT,
      provider,
      inputs,
      change: feeInput,
    });
    return built;
  }

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'better-sqlite3',
      database: ':memory:',
      entities: [
        Subscription,
        AutoCancelPolicy,
        Notification,
        WebhookEndpoint,
        Cancel,
        ScheduledCancel,
        Account,
        Channel,
        Plan,
        SubscriptionLink,
        ChannelAutoCancelPolicy,
        NotificationRead,
        Pull,
      ],
      synchronize: true,
    });
    await dataSource.initialize();

    provider = new MockNetworkProvider({ vmTarget: 'BCH_2026_05' });
    repository = new SubscriptionRepository(dataSource.getRepository(Subscription));
    const tokenActions = new TokenActionsService(provider, repository, {
      servicePkh: SERVICE_PKH_HEX,
      serviceKey: binToHex(SERVICE_KEY),
    });

    const challenges = new ChallengeService();
    const sessions = new SessionService(challenges);
    const guard = new AuthGuard(sessions);
    const policies = new AutoCancelPolicyRepository(dataSource.getRepository(AutoCancelPolicy));
    const notifications = new NotificationRepository(dataSource.getRepository(Notification));
    const webhooks = new WebhookEndpointRepository(dataSource.getRepository(WebhookEndpoint));
    const cancels = new CancelRepository(dataSource.getRepository(Cancel));
    const cancelExecutor = new CancelExecutorService({} as never, cancels, repository, {});
    const scheduledCancels = new ScheduledCancelService(
      dataSource.getRepository(ScheduledCancel),
      repository,
      cancels,
      cancelExecutor,
    );
    const offchain = new OffchainService(
      new AccountRepository(dataSource.getRepository(Account)),
      new ChannelRepository(dataSource.getRepository(Channel)),
      new PlanRepository(dataSource.getRepository(Plan)),
      new SubscriptionLinkRepository(dataSource.getRepository(SubscriptionLink)),
      new ChannelAutoCancelPolicyRepository(dataSource.getRepository(ChannelAutoCancelPolicy)),
    );
    const notificationReads = new NotificationReadRepository(
      dataSource.getRepository(NotificationRead),
    );

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController, SubscriptionsController],
      providers: [
        { provide: SubscriptionRepository, useValue: repository },
        { provide: AutoCancelPolicyRepository, useValue: policies },
        { provide: NotificationRepository, useValue: notifications },
        { provide: NotificationReadRepository, useValue: notificationReads },
        { provide: WebhookEndpointRepository, useValue: webhooks },
        { provide: ScheduledCancelService, useValue: scheduledCancels },
        { provide: OffchainService, useValue: offchain },
        { provide: ChallengeService, useValue: challenges },
        { provide: SessionService, useValue: sessions },
        { provide: AuthGuard, useValue: guard },
        { provide: TokenActionsService, useValue: tokenActions },
        // The oracle routes are exercised in `oracle-actions-api.test.ts`; this
        // suite only needs the token routes, so the oracle service is a stub.
        { provide: OracleActionsService, useValue: {} },
        { provide: PullRepository, useValue: new PullRepository(dataSource.getRepository(Pull)) },
        {
          provide: DiscoveryService,
          useValue: { discover: async () => ({ tracked: false, reason: 'test' }) },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await dataSource.destroy();
  });

  beforeEach(async () => {
    await dataSource.getRepository(Subscription).clear();
    await dataSource.getRepository(AutoCancelPolicy).clear();
    await dataSource.getRepository(Notification).clear();
    await dataSource.getRepository(WebhookEndpoint).clear();
    await dataSource.getRepository(ScheduledCancel).clear();
    await dataSource.getRepository(SubscriptionLink).clear();
    await dataSource.getRepository(Plan).clear();
    await dataSource.getRepository(Channel).clear();
    await dataSource.getRepository(Account).clear();
    await dataSource.getRepository(NotificationRead).clear();
    await dataSource.getRepository(Pull).clear();
    provider.reset();

    broadcastCount = 0;
    const originalSend = provider.sendRawTransaction.bind(provider);
    provider.sendRawTransaction = async (hex: string) => {
      broadcastCount += 1;
      return originalSend(hex);
    };

    supporterToken = await sessionFor(
      SUPPORTER_PKH,
      secp256k1.derivePublicKeyCompressed(SUPPORTER_KEY) as Uint8Array,
      SUPPORTER_KEY,
    );
    supporteeToken = await sessionFor(
      SUPPORTEE_PKH,
      secp256k1.derivePublicKeyCompressed(SUPPORTEE_KEY) as Uint8Array,
      SUPPORTEE_KEY,
    );
    strangerToken = await sessionFor(STRANGER_PKH, STRANGER_PUBKEY, STRANGER_KEY);
  });

  afterEach(() => {
    delete (provider as { sendRawTransaction?: unknown }).sendRawTransaction;
  });

  it('rejects an unauthenticated withdraw-token broadcast with 401', async () => {
    await seedRow();
    await request(app.getHttpServer())
      .post(`/subscriptions/${STATE_CAT}/withdraw-token/broadcast`)
      .send({ signedHex: '00' })
      .expect(401);
  });

  it('returns 404 (not 403) for a non-supporter on withdraw-token broadcast', async () => {
    await seedRow();
    await request(app.getHttpServer())
      .post(`/subscriptions/${STATE_CAT}/withdraw-token/broadcast`)
      .set('Authorization', `Bearer ${supporteeToken}`)
      .send({ signedHex: '00' })
      .expect(404);
    await request(app.getHttpServer())
      .post(`/subscriptions/${STATE_CAT}/withdraw-token/broadcast`)
      .set('Authorization', `Bearer ${strangerToken}`)
      .send({ signedHex: '00' })
      .expect(404);
  });

  it('withdraw-token broadcast relays a client-signed tx and rejects an unsigned placeholder', async () => {
    seedChain(makeState({ lastPeriodTime: Math.floor(Date.now() / 1000) }), 101n);
    await seedRow();

    // The app builds the withdraw: covenant state + escrow, then the supporter's
    // BCH presence input (also the fee/change input).
    const presence: SpendInput = {
      txid: SUPPORTER_TXID,
      vout: 0,
      satoshis: 1_000_000n,
      lockingBytecode: SUPPORTER_LOCK,
    };
    const built = await clientBuild('withdraw', { presence });

    const signed = signPrepared(built.unsignedHex, built.signableInputs, {
      [SUPPORTER_LOCK]: SUPPORTER_KEY,
    });

    const broadcast = await request(app.getHttpServer())
      .post(`/subscriptions/${STATE_CAT}/withdraw-token/broadcast`)
      .set('Authorization', `Bearer ${supporterToken}`)
      .send({ signedHex: signed })
      .expect(201);
    expect(broadcast.body.txid).toMatch(/^[0-9a-f]{64}$/);

    // Re-seed the same outpoints; the unsigned placeholder is rejected (500).
    provider.reset();
    seedChain(makeState({ lastPeriodTime: Math.floor(Date.now() / 1000) }), 101n);
    broadcastCount = 0;
    await request(app.getHttpServer())
      .post(`/subscriptions/${STATE_CAT}/withdraw-token/broadcast`)
      .set('Authorization', `Bearer ${supporterToken}`)
      .send({ signedHex: built.unsignedHex })
      .expect(500);
    expect(broadcastCount).toBe(1);
  });

  it('reactivate-token broadcast relays a client-signed tx', async () => {
    seedChain(makeState(), 2n);
    await seedRow();

    // The fresh funding is a funds-category token UTXO the wallet holds.
    const funding: SpendInput = {
      txid: FUND_TXID,
      vout: 0,
      satoshis: COVENANT_SATS,
      lockingBytecode: SUPPORTER_LOCK,
      token: { category: FUNDS_CAT, amount: 50n },
    };
    const built = await clientBuild('reactivate', { tokenInputs: [funding] });

    const signed = signPrepared(built.unsignedHex, built.signableInputs, {
      [SUPPORTER_LOCK]: SUPPORTER_KEY,
    });
    const broadcast = await request(app.getHttpServer())
      .post(`/subscriptions/${STATE_CAT}/reactivate-token/broadcast`)
      .set('Authorization', `Bearer ${supporterToken}`)
      .send({ signedHex: signed })
      .expect(201);
    expect(broadcast.body.txid).toMatch(/^[0-9a-f]{64}$/);
  });

  it('fund-token is party-scoped and relays a client-signed top-up', async () => {
    seedChain(makeState(), 101n);
    await seedRow();

    // A stranger (not a party) is refused (404).
    await request(app.getHttpServer())
      .post(`/subscriptions/${STATE_CAT}/fund-token/broadcast`)
      .set('Authorization', `Bearer ${strangerToken}`)
      .send({ signedHex: '00' })
      .expect(404);

    // The app builds the top-up: the funder's funds-category UTXO (+ fee input).
    const funding: SpendInput = {
      txid: FUND_TXID,
      vout: 0,
      satoshis: COVENANT_SATS,
      lockingBytecode: SUPPORTER_LOCK,
      token: { category: FUNDS_CAT, amount: 50n },
    };
    const built = await clientBuild('fund', { tokenInputs: [funding] });

    const signed = signPrepared(built.unsignedHex, built.signableInputs, {
      [SUPPORTER_LOCK]: SUPPORTER_KEY,
    });
    const broadcast = await request(app.getHttpServer())
      .post(`/subscriptions/${STATE_CAT}/fund-token/broadcast`)
      .set('Authorization', `Bearer ${supporterToken}`)
      .send({ signedHex: signed })
      .expect(201);
    expect(broadcast.body.txid).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects a broadcast with a missing signedHex with 400', async () => {
    await seedRow();
    await request(app.getHttpServer())
      .post(`/subscriptions/${STATE_CAT}/fund-token/broadcast`)
      .set('Authorization', `Bearer ${supporterToken}`)
      .send({})
      .expect(400);
  });
});
