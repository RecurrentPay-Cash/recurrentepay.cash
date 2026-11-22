/**
 * Typed client for the txserver REST API.
 *
 * The browser calls the txserver directly (CORS is a server requirement — see
 * `txserver-requirements-dapp-handoff.md` §1). Every authenticated call sends
 * the bearer token from `POST /auth/session`; the token is persisted in
 * `localStorage` so a refresh keeps the session.
 *
 * No React here — this module is framework-agnostic and unit-testable with a
 * mocked `fetch`.
 */
import type {
  AutoCancelPolicyInput,
  ChallengeTransaction,
  ChannelAutoCancelPolicy,
  ChannelSummary,
  ChannelUpsertInput,
  ChannelView,
  NotificationView,
  PlanUpsertInput,
  PlanView,
  PreparedTransaction,
  PullView,
  ScheduledCancelView,
  Session,
  SignableInput,
  SubscriptionStatus,
  SubscriptionView,
  WalletUtxo,
} from "./types";

export const SESSION_STORAGE_KEY = "recurrentpay.session";

/** A stored session (token + the pkh it authenticates). */
export interface StoredSession {
  token: string;
  pkh: string;
  expiresAt: number;
}

/** Persistence for the session token. Defaults to `localStorage` when available. */
export interface SessionStore {
  get(): StoredSession | null;
  set(session: StoredSession): void;
  clear(): void;
}

/** A JSON error from the API (`{ statusCode, message }`). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function createLocalSessionStore(
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">,
): SessionStore {
  const resolve = (): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null => {
    if (storage !== undefined) return storage;
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  };
  return {
    get() {
      const store = resolve();
      if (store === null) return null;
      try {
        const raw = store.getItem(SESSION_STORAGE_KEY);
        if (raw === null) return null;
        const parsed = JSON.parse(raw) as Partial<StoredSession>;
        if (
          typeof parsed.token !== "string" ||
          typeof parsed.pkh !== "string" ||
          typeof parsed.expiresAt !== "number"
        ) {
          return null;
        }
        return { token: parsed.token, pkh: parsed.pkh, expiresAt: parsed.expiresAt };
      } catch {
        return null;
      }
    },
    set(session) {
      resolve()?.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    },
    clear() {
      resolve()?.removeItem(SESSION_STORAGE_KEY);
    },
  };
}

export interface TxServerClientOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  sessionStore?: SessionStore;
}

export interface ListSubscriptionsQuery {
  role?: "supporter" | "supportee" | "service";
  state?: SubscriptionStatus;
  channel?: string;
  plan?: string;
}

export class TxServerClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  readonly sessionStore: SessionStore;

  constructor(options: TxServerClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.fetchImpl =
      options.fetchImpl ??
      ((input, init) => fetch(input, init));
    this.sessionStore = options.sessionStore ?? createLocalSessionStore();
  }

  // ---------------------------------------------------------------------------
  // Session
  // ---------------------------------------------------------------------------

  get session(): StoredSession | null {
    return this.sessionStore.get();
  }

  setSession(session: Session): void {
    this.sessionStore.set(session);
  }

  clearSession(): void {
    this.sessionStore.clear();
  }

  /** True when a stored session exists and has not expired. */
  isAuthenticated(now = Math.floor(Date.now() / 1000)): boolean {
    const session = this.sessionStore.get();
    return session !== null && session.expiresAt >= now;
  }

  // ---------------------------------------------------------------------------
  // Auth
  // ---------------------------------------------------------------------------

  /** Request a signed-challenge transaction for a pkh with candidate addresses. */
  async createChallenge(input: {
    pkh: string;
    addresses: Array<{ address: string; index: number }>;
  }): Promise<ChallengeTransaction> {
    return this.request<ChallengeTransaction>("/auth/challenge", {
      method: "POST",
      json: { pkh: input.pkh, addresses: input.addresses },
    });
  }

  /** Exchange a wallet-signed challenge transaction for a bearer session. */
  async createSession(input: {
    pkh: string;
    challenge: string;
    signedTransaction: string;
  }): Promise<Session> {
    const session = await this.request<Session>("/auth/session", {
      method: "POST",
      json: input,
    });
    this.setSession(session);
    return session;
  }

  // ---------------------------------------------------------------------------
  // Wallet
  // ---------------------------------------------------------------------------

  /** UTXOs owned by the authenticated wallet (or a given address). */
  async walletUtxos(query: { pkh?: string; address?: string }): Promise<WalletUtxo[]> {
    const params = new URLSearchParams();
    if (query.pkh !== undefined) params.set("pkh", query.pkh);
    if (query.address !== undefined) params.set("address", query.address);
    return this.request<WalletUtxo[]>(`/wallet/utxos?${params.toString()}`);
  }

  // ---------------------------------------------------------------------------
  // Subscriptions
  // ---------------------------------------------------------------------------

  async listSubscriptions(query: ListSubscriptionsQuery = {}): Promise<SubscriptionView[]> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) params.set(key, String(value));
    }
    const suffix = params.toString() === "" ? "" : `?${params.toString()}`;
    return this.request<SubscriptionView[]>(`/subscriptions${suffix}`);
  }

  async getSubscription(stateCategory: string): Promise<SubscriptionView> {
    return this.request<SubscriptionView>(
      `/subscriptions/${encodeURIComponent(stateCategory)}`,
    );
  }

  /** The caller's pull (payment) history for a subscription, newest first. */
  async listPulls(stateCategory: string): Promise<PullView[]> {
    return this.request<PullView[]>(
      `/subscriptions/${encodeURIComponent(stateCategory)}/pulls`,
    );
  }

  async scheduleCancel(stateCategory: string): Promise<ScheduledCancelView> {
    return this.request<ScheduledCancelView>(
      `/subscriptions/${encodeURIComponent(stateCategory)}/scheduled-cancel`,
      { method: "POST", json: {} },
    );
  }

  async revokeCancel(stateCategory: string): Promise<{ revoked: true }> {
    return this.request<{ revoked: true }>(
      `/subscriptions/${encodeURIComponent(stateCategory)}/scheduled-cancel`,
      { method: "DELETE" },
    );
  }

  async setAutoCancelPolicy(
    stateCategory: string,
    body: AutoCancelPolicyInput,
  ): Promise<unknown> {
    return this.request(
      `/subscriptions/${encodeURIComponent(stateCategory)}/auto-cancel-policy`,
      { method: "POST", json: body },
    );
  }

  /** Register a subscription the web app just created on-chain. */
  async discoverSubscription(body: {
    txid: string;
    stateCategory: string;
    assetType?: "token" | "oracle";
    oraclePubkey?: string;
  }): Promise<unknown> {
    return this.request("/subscriptions/discover", { method: "POST", json: body });
  }

  // ---------------------------------------------------------------------------
  // Notifications
  // ---------------------------------------------------------------------------

  async listNotifications(): Promise<NotificationView[]> {
    return this.request<NotificationView[]>("/notifications");
  }

  /** Mark one notification read for the caller (idempotent). */
  async markNotificationRead(id: number | string): Promise<NotificationView> {
    return this.request<NotificationView>(
      `/notifications/${encodeURIComponent(String(id))}/read`,
      { method: "POST", json: {} },
    );
  }

  /** Mark every notification the caller can see read (idempotent). */
  async markAllNotificationsRead(): Promise<{ marked: number }> {
    return this.request<{ marked: number }>("/notifications/read-all", {
      method: "POST",
      json: {},
    });
  }

  /** The caller's effective channel-level auto-cancel policy (owner-scoped). */
  async channelAutoCancelPolicy(): Promise<ChannelAutoCancelPolicy> {
    return this.request<ChannelAutoCancelPolicy>("/offchain/channel/auto-cancel");
  }

  async setChannelAutoCancelPolicy(
    body: ChannelAutoCancelPolicy,
  ): Promise<ChannelAutoCancelPolicy> {
    return this.request<ChannelAutoCancelPolicy>("/offchain/channel/auto-cancel", {
      method: "PUT",
      json: body,
    });
  }

  async subscriptionNotifications(stateCategory: string): Promise<NotificationView[]> {
    return this.request<NotificationView[]>(
      `/subscriptions/${encodeURIComponent(stateCategory)}/notifications`,
    );
  }

  // ---------------------------------------------------------------------------
  // Channels & plans (public reads)
  // ---------------------------------------------------------------------------

  async getChannel(channelId: string | number): Promise<ChannelView> {
    return this.request<ChannelView>(
      `/offchain/channels/${encodeURIComponent(String(channelId))}`,
    );
  }

  async listChannels(): Promise<ChannelSummary[]> {
    return this.request<ChannelSummary[]>("/offchain/channels");
  }

  async planData(channelId?: string | number): Promise<PlanView[]> {
    const suffix =
      channelId === undefined
        ? ""
        : `?channelId=${encodeURIComponent(String(channelId))}`;
    return this.request<PlanView[]>(`/offchain/plan-data${suffix}`);
  }

  // ---------------------------------------------------------------------------
  // Channels & plans (owner writes)
  // ---------------------------------------------------------------------------

  async myChannel(): Promise<ChannelView | null> {
    return this.request<ChannelView | null>("/offchain/channel");
  }

  async createChannel(body: ChannelUpsertInput): Promise<ChannelView> {
    return this.request<ChannelView>("/offchain/channel", {
      method: "POST",
      json: body,
    });
  }

  async updateChannel(body: ChannelUpsertInput): Promise<ChannelView> {
    return this.request<ChannelView>("/offchain/channel", {
      method: "PUT",
      json: body,
    });
  }

  async myPlans(): Promise<PlanView[]> {
    return this.request<PlanView[]>("/offchain/plans");
  }

  async createPlan(body: PlanUpsertInput): Promise<PlanView> {
    return this.request<PlanView>("/offchain/plans", {
      method: "POST",
      json: body,
    });
  }

  async updatePlan(planId: number, body: PlanUpsertInput): Promise<PlanView> {
    return this.request<PlanView>(`/offchain/plans/${planId}`, {
      method: "PUT",
      json: body,
    });
  }

  async hidePlan(planId: number): Promise<PlanView> {
    return this.request<PlanView>(`/offchain/plans/${planId}`, {
      method: "DELETE",
    });
  }

  async linkSubscription(
    subscriptionId: string,
    planId: number,
  ): Promise<unknown> {
    return this.request(
      `/offchain/subscriptions/${encodeURIComponent(subscriptionId)}/link`,
      { method: "POST", json: { planId } },
    );
  }

  // ---------------------------------------------------------------------------
  // Actions (prepare → wallet-sign → broadcast)
  // ---------------------------------------------------------------------------

  async prepareTokenFund(
    stateCategory: string,
    body: { funderInput: RawTokenInput; strayInputs?: RawTokenInput[] },
  ): Promise<PreparedTransaction & { total: string }> {
    return this.request(
      `/subscriptions/${encodeURIComponent(stateCategory)}/fund-token/prepare`,
      { method: "POST", json: body },
    );
  }

  async broadcastTokenFund(
    stateCategory: string,
    signedHex: string,
  ): Promise<{ stateCategory: string; txid: string }> {
    return this.request(
      `/subscriptions/${encodeURIComponent(stateCategory)}/fund-token/broadcast`,
      { method: "POST", json: { signedHex } },
    );
  }

  async prepareTokenWithdraw(
    stateCategory: string,
    body: { supporterInput?: RawInput; strayInputs?: RawTokenInput[] },
  ): Promise<
    PreparedTransaction & { gross: string; fee: string; payout: string; retained: string }
  > {
    return this.request(
      `/subscriptions/${encodeURIComponent(stateCategory)}/withdraw-token/prepare`,
      { method: "POST", json: body },
    );
  }

  async broadcastTokenWithdraw(
    stateCategory: string,
    signedHex: string,
  ): Promise<{ stateCategory: string; txid: string }> {
    return this.request(
      `/subscriptions/${encodeURIComponent(stateCategory)}/withdraw-token/broadcast`,
      { method: "POST", json: { signedHex } },
    );
  }

  async prepareTokenReactivate(
    stateCategory: string,
    body: { fundingInputs: RawTokenInput[] },
  ): Promise<
    PreparedTransaction & { supporteeAmount: string; fee: string; newFunds: string }
  > {
    return this.request(
      `/subscriptions/${encodeURIComponent(stateCategory)}/reactivate-token/prepare`,
      { method: "POST", json: body },
    );
  }

  async broadcastTokenReactivate(
    stateCategory: string,
    signedHex: string,
  ): Promise<{ stateCategory: string; txid: string }> {
    return this.request(
      `/subscriptions/${encodeURIComponent(stateCategory)}/reactivate-token/broadcast`,
      { method: "POST", json: { signedHex } },
    );
  }

  async prepareOracleWithdraw(
    stateCategory: string,
    body: { supporterInput?: RawInput },
  ): Promise<
    PreparedTransaction & { gross: string; fee: string; payout: string; retained: string }
  > {
    return this.request(
      `/subscriptions/${encodeURIComponent(stateCategory)}/withdraw/prepare`,
      { method: "POST", json: body },
    );
  }

  async broadcastOracleWithdraw(
    stateCategory: string,
    signedHex: string,
  ): Promise<{ stateCategory: string; txid: string }> {
    return this.request(
      `/subscriptions/${encodeURIComponent(stateCategory)}/withdraw/broadcast`,
      { method: "POST", json: { signedHex } },
    );
  }

  async prepareOracleReactivate(
    stateCategory: string,
    body: { fundingInputs: RawInput[] },
  ): Promise<
    PreparedTransaction & { supporteeAmount: string; fee: string; newFunds: string }
  > {
    return this.request(
      `/subscriptions/${encodeURIComponent(stateCategory)}/reactivate/prepare`,
      { method: "POST", json: body },
    );
  }

  async broadcastOracleReactivate(
    stateCategory: string,
    signedHex: string,
  ): Promise<{ stateCategory: string; txid: string }> {
    return this.request(
      `/subscriptions/${encodeURIComponent(stateCategory)}/reactivate/broadcast`,
      { method: "POST", json: { signedHex } },
    );
  }

  // ---------------------------------------------------------------------------
  // Transport
  // ---------------------------------------------------------------------------

  private async request<T>(
    path: string,
    options: {
      method?: string;
      json?: unknown;
      headers?: Record<string, string>;
    } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      accept: "application/json",
      ...options.headers,
    };
    const session = this.sessionStore.get();
    if (session !== null) headers.authorization = `Bearer ${session.token}`;
    let body: string | undefined;
    if (options.json !== undefined) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(options.json);
    }
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: options.method ?? "GET",
      headers,
      body,
    });
    const text = await response.text();
    const parsed = text === "" ? undefined : safeJson(text);
    if (!response.ok) {
      const message =
        (parsed as { message?: string | string[] } | undefined)?.message;
      throw new ApiError(
        response.status,
        Array.isArray(message)
          ? message.join(", ")
          : (message ?? `Request failed (${response.status})`),
        parsed,
      );
    }
    return parsed as T;
  }
}

/** A raw presence/funding input (P2PKH) — no key. */
export interface RawInput {
  txid: string;
  vout: number;
  satoshis: string;
  lockingBytecode: string;
}

/** A raw token input: a `RawInput` plus category and fungible amount. */
export interface RawTokenInput extends RawInput {
  category: string;
  amount: string;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Normalize a wallet UTXO into the raw input a prepare route expects. */
export function toRawInput(utxo: WalletUtxo): RawInput {
  return {
    txid: utxo.txid,
    vout: utxo.vout,
    satoshis: utxo.satoshis,
    lockingBytecode: utxo.lockingBytecode,
  };
}

/** Normalize a token wallet UTXO into a raw token input. */
export function toRawTokenInput(utxo: WalletUtxo): RawTokenInput {
  if (utxo.token === undefined || utxo.token === null) {
    throw new Error("wallet UTXO carries no token");
  }
  return {
    ...toRawInput(utxo),
    category: utxo.token.category,
    amount: utxo.token.amount,
  };
}

/** `SignableInput` guard for callers that only get partial data. */
export function isSignableInput(value: unknown): value is SignableInput {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as SignableInput).inputIndex === "number"
  );
}
