/**
 * Pull executor (task 8.5, spec § Due-pull execution, § Operational safety,
 * § Platform authorization; add-app-side-tx task 4.1).
 *
 * Builds and broadcasts the `pull` transaction for a due subscription. The tx
 * layout and the fee/change decision come from the **shared builder**
 * (`shared`: `readCovenant` + `planPull` + `buildAction`) — the same code the web
 * app uses, so an app-built tx and a server-built tx for the same state + action
 * are byte-identical.
 *
 *   n = truncate((now − lastPeriodTime) / period)
 *   spendable = escrow − SEED
 *   m = min(n, floor(spendable / amount))
 *
 * Output layout (fixed indices; the contract's `pull`):
 *   0 supportee: P2PKH(supporteePkh), fundsCategory, gross − fee
 *   1 service:   P2PKH(servicePkh),   fundsCategory, fee
 *   2 state:     covenant lock, stateCategory + 0x01 mutable, re-encoded state
 *   3 funds:     covenant lock, fundsCategory, escrow − gross
 *
 * The tx carries the **current unix time** in nLockTime (the contract binds
 * `tx.locktime`) and a service-address presence input (P2PKH) so the platform
 * authorizes the pull. A tail BCH change output is allowed (it carries no
 * token).
 *
 * Idempotency: `executePull` takes an in-process mutex per subscription and
 * records a `pull` row before broadcasting, so two cycles racing on the same
 * boundary broadcast exactly once (spec § Operational safety — double-pull
 * prevention). The `pull` table's unique index on `(subscription_id,
 * broadcast_at)` extends the guard across processes.
 *
 * Broadcast path: the executor broadcasts through the CashScript `NetworkProvider`
 * (`sendRawTransaction`) — the same provider it reads the covenant with.
 */
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { NetworkProvider } from 'cashscript';
import { hexToBin, sha256 } from '@bitauth/libauth';
import {
  buildAction,
  planPull,
  readCovenant,
  type SpendInput,
  type SubscriptionState,
  type UtxoLike,
} from 'shared';
import type { Subscription } from '../db/subscription.entity.js';
import { PullRepository } from './pull.repository.js';
import { SubscriptionRepository } from '../subscription/subscription.repository.js';
import { signServiceInput } from './sign-built.js';

/** The platform service key/pkh (env-only in production). */
export interface PullExecutorConfig {
  /** Platform service pkh (hex) — the presence input for authorized txs. */
  servicePkh?: string;
  /** Platform service private key (hex) — env only, never committed. */
  serviceKey?: string;
}

export interface BuildPullOptions {
  /** Unix seconds "now" — becomes the tx nLockTime. */
  now: number;
  /** Fee rate in sats/byte for the BCH change output (default 1). */
  feeRate?: number;
}

export interface BuiltPull {
  /** Signed transaction hex. */
  hex: string;
  /** The txid the transaction will have once broadcast. */
  txid: string;
  /** Periods settled (`m`). */
  periodsSettled: bigint;
  /** Gross paid to the supportee (`m · amount`). */
  gross: bigint;
  /** Service fee (`m · perPeriodFee(amount)`). */
  fee: bigint;
  /** The state written back on the state output. */
  nextState: SubscriptionState;
  /** The state's new settlement anchor (the txserver row's `lastPeriodTime`). */
  lastPeriodTime: number;
  /** The escrow left on the covenant after the settlement. */
  escrow: bigint;
}

export interface PullResult {
  /** Whether a transaction was actually broadcast this call. */
  broadcast: boolean;
  /** The txid (the existing one when the pull was skipped). */
  txid: string;
  periodsSettled: bigint;
  gross: bigint;
  fee: bigint;
}

@Injectable()
export class PullExecutorService {
  private readonly logger = new Logger(PullExecutorService.name);
  /** In-process serialization: subscription id → the tail of its pull chain. */
  private readonly inFlight = new Map<string, Promise<unknown>>();

  constructor(
    @Inject('PULL_NETWORK_PROVIDER') private readonly provider: NetworkProvider,
    private readonly pulls: PullRepository,
    private readonly subscriptions: SubscriptionRepository,
    @Inject('PULL_EXECUTOR_CONFIG') private readonly config: PullExecutorConfig,
  ) {}

  /**
   * Build the signed pull transaction for a due subscription.
   *
   * Reads the covenant's UTXOs from the provider (state NFT + co-created escrow),
   * plans the settlement with the shared builder, and signs the platform's
   * presence/fee input. Throws when the subscription is not due or the escrow
   * cannot cover a period — the caller treats that as "no pull".
   */
  async buildPull(sub: Subscription, options: BuildPullOptions): Promise<BuiltPull> {
    const now = options.now;
    const feeRate = options.feeRate ?? 1;
    const covenantAddress = sub.covenantAddress();

    const covenantUtxos = await this.readCovenantUtxos(sub, covenantAddress);
    const view = readCovenant(covenantUtxos, sub.stateCategory);
    const plan = planPull(view, now);

    // Platform authorization: a service-address presence input (spec § Platform
    // authorization). The service key also pays the fee and receives BCH change.
    // The input is a REAL service UTXO read from the provider — never fabricated:
    // a made-up outpoint would be rejected by a real node.
    const serviceInput = await this.serviceInput();
    const built = buildAction({
      plan,
      stateCategory: sub.stateCategory,
      provider: this.provider,
      inputs: [serviceInput],
      feeRate,
    });
    // The server holds the service key: sign the platform presence input.
    const hex = signServiceInput(built, serviceInput, this.serviceKey());

    const nextState = plan.nextState as SubscriptionState;
    return {
      hex,
      txid: txidOf(hex),
      periodsSettled: plan.settlement!.m,
      gross: plan.settlement!.gross,
      fee: plan.settlement!.fee,
      nextState,
      lastPeriodTime: nextState.lastPeriodTime,
      escrow: plan.escrow!,
    };
  }

  /**
   * Build and broadcast the pull, idempotently per boundary.
   *
   * Calls for the same subscription are **serialized** (a per-subscription
   * promise chain): the first runs and records the `pull` row before
   * broadcasting; any caller that arrives while it is in flight waits for it,
   * then re-checks the DB and **skips** (returns `broadcast: false`) because the
   * boundary is already settled — spec § Operational safety, "the second cycle
   * detects the pending/confirmed pull and skips".
   */
  async executePull(sub: Subscription, options: BuildPullOptions): Promise<PullResult> {
    const key = sub.stateCategory;
    const previous = this.inFlight.get(key) ?? Promise.resolve();
    const run = previous
      .catch(() => undefined)
      .then(() => this.runPull(sub, options));
    // Keep the chain alive even if this pull throws (so later callers still run),
    // and evict the entry once it settles so the map does not grow without bound.
    // Compare identity before deleting so a newer chain entry is not removed.
    const chain = run.catch(() => undefined);
    this.inFlight.set(key, chain);
    void chain.finally(() => {
      if (this.inFlight.get(key) === chain) this.inFlight.delete(key);
    });
    return run;
  }

  private async runPull(sub: Subscription, options: BuildPullOptions): Promise<PullResult> {
    // Idempotency: a pull already recorded at or after this boundary means the
    // boundary was settled by an earlier cycle.
    const latest = await this.pulls.findLatest(sub.stateCategory);
    if (latest !== null && Number(latest.broadcastAt) >= options.now) {
      return {
        broadcast: false,
        txid: latest.txid,
        periodsSettled: BigInt(latest.periodsSettled),
        gross: BigInt(latest.gross),
        fee: BigInt(latest.fee),
      };
    }

    const built = await this.buildPull(sub, options);

    // Record the pull BEFORE broadcasting so a racing cycle sees it (spec
    // § Operational safety — no double-pulls for the same boundary). The unique
    // index on `(subscription_id, broadcast_at)` guards cross-process races: a
    // second writer's insert violates it, and we treat that as "already pulled".
    let row;
    try {
      row = await this.pulls.insert({
        subscriptionId: sub.stateCategory,
        txid: built.txid,
        periodsSettled: built.periodsSettled,
        gross: built.gross,
        fee: built.fee,
        broadcastAt: options.now,
        status: 'accepted',
      });
    } catch (error) {
      const raced = await this.pulls.findLatest(sub.stateCategory);
      if (raced !== null && Number(raced.broadcastAt) >= options.now) {
        return {
          broadcast: false,
          txid: raced.txid,
          periodsSettled: BigInt(raced.periodsSettled),
          gross: BigInt(raced.gross),
          fee: BigInt(raced.fee),
        };
      }
      throw error;
    }

    // Reconcile the row on a failed broadcast: it was written `accepted` before
    // the send, so a throw must not leave a false "accepted" audit record
    // (spec § Postgres schema — the `failed` status). Rethrow so the scheduler
    // logs and skips.
    let txid: string;
    try {
      txid = await this.provider.sendRawTransaction(built.hex);
    } catch (error) {
      await this.pulls.markFailed(row.id);
      throw error;
    }
    this.logger.log(
      `pull broadcast for ${sub.stateCategory}: ${txid} (m=${built.periodsSettled}, gross=${built.gross}, fee=${built.fee})`,
    );
    // Cache the new anchor/escrow so the derived-state reads stay exact.
    await this.subscriptions.upsert({
      stateCategory: sub.stateCategory,
      stateOutpoint: sub.stateOutpoint,
      escrowOutpoint: sub.escrowOutpoint,
      assetType: sub.assetType,
      fundsCategory: sub.fundsCategory,
      mode: sub.mode,
      supporterPkh: sub.supporterPkh,
      supporteePkh: sub.supporteePkh,
      servicePkh: sub.servicePkh,
      amount: built.nextState.amount,
      amountNext: built.nextState.amountNext,
      period: built.nextState.period,
      periodNext: built.nextState.periodNext,
      lastPeriodTime: built.lastPeriodTime,
      escrowBalance: built.escrow,
      status: sub.status,
      nextPaymentAt: built.lastPeriodTime + built.nextState.period,
      oraclePkHash: sub.oraclePkHash,
      oraclePubkey: sub.oraclePubkey,
      lastRate: sub.lastRate,
    });
    return {
      broadcast: true,
      txid,
      periodsSettled: built.periodsSettled,
      gross: built.gross,
      fee: built.fee,
    };
  }

  /** The covenant's UTXOs from the provider, in the shared builder's shape. */
  private async readCovenantUtxos(
    sub: Subscription,
    covenantAddress: string,
  ): Promise<UtxoLike[]> {
    const utxos = await this.provider.getUtxosForLockingBytecode(covenantAddress);
    return utxos.map((utxo) => ({
      txid: utxo.txid,
      vout: utxo.vout,
      satoshis: utxo.satoshis,
      // The shared builder's escrow-identity check compares this to the covenant
      // P2SH32 lock. A provider that omits it (the mock) is trusted.
      lockingBytecode: utxo.lockingBytecode ?? covenantAddress,
      ...(utxo.token === undefined ? {} : { token: utxo.token }),
    }));
  }

  /**
   * The real service UTXO to use as the presence input, read from the provider.
   *
   * The contract only checks that the service pkh is present in an input, but a
   * real node checks the input exists — so this must be an actual outpoint. The
   * service key pays the fee and receives the change, so the UTXO must cover the
   * fee; the largest one is picked to minimize the change output. Throws when the
   * service address holds nothing (the platform must fund its fee key).
   */
  private async serviceInput(): Promise<SpendInput> {
    const lock = this.serviceLock();
    const utxos = await this.provider.getUtxosForLockingBytecode(lock);
    if (utxos.length === 0) {
      throw new Error('pull: no service UTXOs to pay the fee');
    }
    const best = utxos.reduce((pick, u) => (u.satoshis > pick.satoshis ? u : pick));
    return {
      txid: best.txid,
      vout: best.vout,
      satoshis: best.satoshis,
      // The provider may omit the lock (the mock does); fall back to the derived one.
      lockingBytecode: best.lockingBytecode ?? lock,
    };
  }

  private serviceKey(): Uint8Array {
    if (this.config.serviceKey === undefined || this.config.serviceKey === '') {
      throw new Error('pull: SERVICE_KEY is not configured');
    }
    return hexToBin(this.config.serviceKey);
  }

  private serviceLock(): string {
    if (this.config.servicePkh === undefined || this.config.servicePkh === '') {
      throw new Error('pull: SERVICE_PKH is not configured');
    }
    return '76a914' + this.config.servicePkh.toLowerCase() + '88ac';
  }
}

/** The txid of a raw transaction hex (double-sha256, reversed). */
export function txidOf(hex: string): string {
  const digest = sha256.hash(sha256.hash(hexToBin(hex)));
  return Buffer.from(Uint8Array.from([...digest].reverse())).toString('hex');
}
