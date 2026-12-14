/**
 * Runtime configuration for the web app.
 *
 * The browser talks to the txserver directly (no Next proxy); the base URL must
 * be set via `NEXT_PUBLIC_TXSERVER_URL`; chain reads/broadcasts go straight to our
 * own Electrum server over WSS (`NEXT_PUBLIC_ELECTRUM_WSS_URL`).
 * `NEXT_PUBLIC_BCH_NETWORK` selects the
 * cashaddr prefix used for display — it never appears as a network indicator in
 * the UI (production is mainnet only, per PRODUCT.md); it only affects how an
 * address string is rendered/parsed.
 */
export type BchNetwork = "mainnet" | "testnet" | "regtest";

import type { UnitKey } from "@/lib/units";

export interface WebConfig {
  /** Base URL of the txserver REST API (no trailing slash). */
  txserverUrl: string;
  /**
   * The URL of **our own** Electrum server, fronted by the WebSocket↔TCP proxy
   * (`websockify`). The app reads UTXOs/tip and broadcasts over this WSS
   * connection (add-app-side-tx design.md § D2). Never a public external
   * Electrum-WS endpoint.
   */
  electrumWssUrl: string;
  /** BCH network for address display/encoding. */
  network: BchNetwork;
  /** Platform service pkh (hex), used to build a subscription's commitment. */
  servicePkh?: string;
  /**
   * Known stablecoin **funds categories** by display unit (PUSD/MUSD). Used as a
   * fallback when a plan's `asset` is the coarse `'token'` rather than a category.
   */
  tokenCategories: Partial<Record<UnitKey, string>>;
}

const DEFAULT_TXSERVER_URL = "http://localhost:3001";
/**
 * Dev default: the websockify proxy in `docker-compose.yml` in front of the local
 * Fulcrum (port 50003 — 50002 is Fulcrum's TLS-Electrum port, not a WebSocket).
 * Production must set `NEXT_PUBLIC_ELECTRUM_WSS_URL` to our own proxied server —
 * there is no public-endpoint fallback.
 */
const DEFAULT_ELECTRUM_WSS_URL = "ws://localhost:50003";

function normalizeBase(url: string): string {
  return url.replace(/\/+$/, "");
}

function parseNetwork(value: string | undefined): BchNetwork {
  if (value === "testnet" || value === "regtest" || value === "mainnet") {
    return value;
  }
  return "mainnet";
}

/** A 32-byte token category in display (UI) order. */
function parseCategory(value: string | undefined): string | undefined {
  return value !== undefined && /^[0-9a-f]{64}$/i.test(value)
    ? value.toLowerCase()
    : undefined;
}

/**
 * Resolve the web config from an env-like record. Kept pure so it is unit
 * testable without touching `process.env`.
 */
export function resolveConfig(
  env: Record<string, string | undefined>,
): WebConfig {
  const raw = env.NEXT_PUBLIC_TXSERVER_URL?.trim();
  const electrumRaw = env.NEXT_PUBLIC_ELECTRUM_WSS_URL?.trim();
  return {
    txserverUrl: normalizeBase(raw && raw.length > 0 ? raw : DEFAULT_TXSERVER_URL),
    // Our own proxied Electrum server. A misconfigured value (e.g. a tcp:// or
    // electrum:// URL) is kept verbatim so the chain client fails loudly on first
    // use instead of silently falling back to a third party.
    electrumWssUrl:
      electrumRaw !== undefined && electrumRaw.length > 0
        ? electrumRaw
        : DEFAULT_ELECTRUM_WSS_URL,
    network: parseNetwork(env.NEXT_PUBLIC_BCH_NETWORK),
    servicePkh:
      env.NEXT_PUBLIC_SERVICE_PKH !== undefined &&
      /^[0-9a-f]{40}$/i.test(env.NEXT_PUBLIC_SERVICE_PKH)
        ? env.NEXT_PUBLIC_SERVICE_PKH.toLowerCase()
        : undefined,
    tokenCategories: {
      PUSD: parseCategory(env.NEXT_PUBLIC_PUSD_CATEGORY),
      MUSD: parseCategory(env.NEXT_PUBLIC_MUSD_CATEGORY),
    },
  };
}

/** The app config, resolved once from the build-time public env. */
export const webConfig: WebConfig = resolveConfig({
  NEXT_PUBLIC_TXSERVER_URL: process.env.NEXT_PUBLIC_TXSERVER_URL,
  NEXT_PUBLIC_ELECTRUM_WSS_URL: process.env.NEXT_PUBLIC_ELECTRUM_WSS_URL,
  NEXT_PUBLIC_BCH_NETWORK: process.env.NEXT_PUBLIC_BCH_NETWORK,
  NEXT_PUBLIC_SERVICE_PKH: process.env.NEXT_PUBLIC_SERVICE_PKH,
  NEXT_PUBLIC_PUSD_CATEGORY: process.env.NEXT_PUBLIC_PUSD_CATEGORY,
  NEXT_PUBLIC_MUSD_CATEGORY: process.env.NEXT_PUBLIC_MUSD_CATEGORY,
});
