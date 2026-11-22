/**
 * Shapes returned by the txserver REST API. These mirror the server's view
 * objects (`apps/txserver/src/api/subscriptions.controller.ts`,
 * `offchain.controller.ts`, `notifications.controller.ts`). Keep them in sync
 * via `txserver-requirements-dapp-handoff.md`.
 */

/** Derived subscription status (the covenant/clock state; never trusted stored). */
export type SubscriptionStatus =
  | "active"
  | "paused"
  | "due"
  | "canceled"
  | "degraded";

export type PartyRole = "supporter" | "supportee" | "service";

/** A subscription as returned by `GET /subscriptions[/:id]`. */
export interface SubscriptionView {
  stateCategory: string;
  stateOutpoint: string | null;
  escrowOutpoint: string | null;
  assetType: "token" | "oracle";
  /** Token category of the sub's funds UTXO (token subs only; handoff §15). */
  fundsCategory?: string;
  mode: number;
  role: PartyRole;
  supporterPkh: string;
  supporteePkh: string;
  servicePkh: string;
  /** Amount in the sub's display minor unit (integer string). */
  amount: string;
  amountNext: string;
  /** Period in seconds. */
  period: number;
  periodNext: number;
  lastPeriodTime: number;
  /** Escrow balance (seed included) — token base units, or sats for oracle subs. */
  escrow: string;
  status: SubscriptionStatus;
  nextPaymentAt: number;
  n: string;
  m: string;
  arrears: string;
  payable: string;
  owedPreSettle: string;
  futurePeriods: string;
  history?: unknown[];
  /** Plan/channel context (when the sub is linked to a plan). */
  channelId?: number;
  planId?: number;
  planTitle?: string;
  benefits?: string[];
}

/** A pull in a subscription's payment history (`GET /subscriptions/:id/pulls`). */
export interface PullView {
  id: number;
  txid: string;
  periodsSettled: string;
  gross: string;
  fee: string;
  broadcastAt: number;
  /** `accepted` | `confirmed` | `failed`. */
  status: string;
}

/** A persisted notification row (`GET /notifications`). */
export interface NotificationView {
  id: number;
  subscriptionId: string;
  type: string;
  payload: Record<string, unknown>;
  createdAt: number;
  deliveredAt: number | null;
  deliveryAttempts: number;
  /** When the caller read it (unix seconds), or null when unread. */
  readAt?: number | null;
  /** Whether the caller has not read it (server read-state). */
  unread?: boolean;
}

/** The effective channel-level auto-cancel policy. */
export interface ChannelAutoCancelPolicy {
  thresholdPeriods: number;
  graceSeconds: number;
  enabled: boolean;
}

/** A channel plan (`GET /offchain/channels/:id`, `GET /offchain/plans`, …). */
export interface PlanView {
  id: number;
  channelId: number;
  title: string;
  description: string | null;
  amount: string;
  period: number;
  asset: string;
  benefits: string[] | null;
  defaultMode: number;
  visible: boolean;
  /** Display denomination (`BCH`/`PUSD`/`MUSD`/`USD`/`XAU`), or null when unset. */
  unit: string | null;
}

/** A channel with its visible plans. */
export interface ChannelView {
  id: number;
  title: string;
  cover: string | null;
  description: string | null;
  payoutAddress: string | null;
  offeredAssets: string[] | null;
  defaultMode: number;
  plans: PlanView[];
}

/** A channel summary for the discovery/demo picker. */
export interface ChannelSummary {
  id: number;
  title: string;
  cover: string | null;
  description: string | null;
}

export interface Session {
  token: string;
  pkh: string;
  expiresAt: number;
}

export interface ChallengeTransaction {
  challenge: string;
  unsignedHex: string;
  /** Source output per input, in tx order (WizardConnect `sourceOutputs`). */
  sourceOutputs: unknown[];
  inputIndex: number;
  addressIndex: number;
  expiresAt: number;
}

/** A raw UTXO belonging to the caller's wallet. */
export interface WalletUtxo {
  txid: string;
  vout: number;
  satoshis: string;
  lockingBytecode: string;
  address: string;
  token?: {
    category: string;
    amount: string;
    nft?: unknown;
  } | null;
}

/** A signable input returned by a prepare route. */
export interface SignableInput {
  inputIndex: number;
  address: string;
  /** HD receive-path index, when the server can determine it. */
  addressIndex?: number;
}

export interface PreparedTransaction {
  unsignedHex: string;
  signableInputs: SignableInput[];
  /** Source outputs per input, in tx order (WizardConnect `sourceOutputs`). */
  sourceOutputs: unknown[];
}

export interface AutoCancelPolicyInput {
  thresholdPeriods: number;
  graceSeconds: number;
  enabled: boolean;
}

export interface ScheduledCancelView {
  stateCategory?: string;
  boundaryAt?: number;
  state?: string;
  [key: string]: unknown;
}

export interface ChannelUpsertInput {
  title?: string;
  cover?: string | null;
  description?: string | null;
  payoutAddress?: string | null;
  offeredAssets?: string[] | null;
  defaultMode?: number;
}

export interface PlanUpsertInput {
  title?: string;
  description?: string | null;
  amount?: string;
  period?: number;
  asset?: string;
  benefits?: string[] | null;
  defaultMode?: number;
  unit?: string;
}
