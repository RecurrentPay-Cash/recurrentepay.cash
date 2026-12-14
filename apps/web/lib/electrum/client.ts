/**
 * Electrum over WebSocket — the app's direct chain access (add-app-side-tx task 2.2).
 *
 * Browsers cannot open raw TCP, but they **can** speak Electrum over **WebSocket**
 * (the Cashonize pattern, `@electrum-cash/web-socket`). The app connects over WSS
 * to **our own** Electrum/Fulcrum server, fronted by a WebSocket↔TCP proxy
 * (`websockify` in `docker-compose.yml`). It never points at a public external
 * Electrum-WS server (design.md § D2 — that would add an untrusted third party).
 *
 * Everything the app needs from the chain goes through this one connection:
 *  - `listUnspent` — a wallet address's UTXOs (to build a tx);
 *  - `headersTip` — the current tip height (freshness / locktime sanity);
 *  - `broadcast` — `blockchain.transaction.broadcast`, returning the txid.
 *
 * The module is split into a pure config/validation layer (unit-tested without a
 * socket) and a thin client that wraps the Electrum client.
 */
import { createHash } from "node:crypto";
import { ElectrumWebSocket } from "@electrum-cash/web-socket";
import { ElectrumClient } from "@electrum-cash/network";

/** The Electrum methods the app uses (kept narrow: no generic RPC surface). */
export type ElectrumChainMethod =
  | "blockchain.scripthash.listunspent"
  | "blockchain.headers.tip"
  | "blockchain.transaction.broadcast";

/** A chain UTXO as Electrum reports it. Categories are **display** order. */
export interface ElectrumUtxo {
  txid: string;
  vout: number;
  satoshis: bigint;
  height: number;
  /** Display order category, when the output is a token UTXO. */
  category?: string;
  /** Fungible token amount (base units), when present. */
  amount?: bigint;
  /** The NFT capability, when the output carries one. */
  nft?: { capability: "none" | "mutable" | "minting"; commitment: string };
}

/** The chain tip. */
export interface ElectrumTip {
  height: number;
  /** The raw 80-byte block header (hex), when the server supplies it. */
  header?: string;
}

/** The `ElectrumClient` constructor shape (injectable for tests). */
export interface ElectrumClientLike {
  connect(): Promise<void>;
  disconnect(force?: boolean, retainSubscriptions?: boolean): Promise<boolean | void>;
  request(method: string, ...parameters: Array<string | number | boolean | null>): Promise<unknown>;
}

export interface ElectrumChainClientOptions {
  /** `wss://` or `ws://` URL of OUR proxied Electrum server (not a public endpoint). */
  url: string;
  /**
   * Build the underlying Electrum client. Defaults to `@electrum-cash/network`'s
   * `ElectrumClient` over `@electrum-cash/web-socket`. Injected in tests.
   */
  createClient?: (url: string) => ElectrumClientLike;
  /** Protocol version to negotiate (default `1.4.3`, what Fulcrum speaks). */
  protocolVersion?: string;
}

/**
 * Validate an Electrum-over-WebSocket endpoint URL.
 *
 * Only `ws:`/`wss:` URLs with a host are accepted. The caller is responsible for
 * pointing it at our own proxied server (`NEXT_PUBLIC_ELECTRUM_WSS_URL`); there
 * is no allow-list of public endpoints and no fallback — a misconfigured app
 * fails loudly instead of silently trusting a third party.
 */
export function validateElectrumWssUrl(url: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      `Electrum endpoint "${url}" is not a valid URL — set NEXT_PUBLIC_ELECTRUM_WSS_URL to our proxied Electrum server.`,
    );
  }
  if (parsed.protocol !== "wss:" && parsed.protocol !== "ws:") {
    throw new Error(
      `Electrum endpoint must be a WebSocket URL (ws:// or wss://, fronted by websockify); got "${parsed.protocol}".`,
    );
  }
  if (parsed.hostname === "") {
    throw new Error("Electrum endpoint must name a host.");
  }
  return parsed;
}

/**
 * The Electrum scripthash of a locking bytecode: the SHA-256 of the script,
 * byte-reversed and hex-encoded (Electrum protocol § scripthash).
 */
export function scripthash(lockingBytecodeHex: string): string {
  const digest = sha256Hash(hexToBytes(lockingBytecodeHex));
  return bytesToHex(Array.from(digest).reverse());
}

/** An unbanked Electrum connection: connect lazily, use, disconnect. */
export interface ElectrumChain {
  listUnspent(lockingBytecodeHex: string): Promise<ElectrumUtxo[]>;
  headersTip(): Promise<ElectrumTip>;
  broadcast(signedHex: string): Promise<string>;
}

/**
 * Create the app's Electrum-over-WSS chain client.
 *
 * The connection is opened on demand and reused; `disconnect()` closes it. Every
 * call goes over the same WSS connection (design.md § D3 — broadcast over the
 * same socket as reads, no server hop).
 */
export function createElectrumChain(options: ElectrumChainClientOptions): ElectrumChain & {
  disconnect(): Promise<void>;
} {
  validateElectrumWssUrl(options.url);
  const createClient = options.createClient ?? defaultClientFactory;
  const version = options.protocolVersion ?? "1.4.3";
  let client: ElectrumClientLike | null = null;
  let connecting: Promise<ElectrumClientLike> | null = null;

  async function ensure(): Promise<ElectrumClientLike> {
    if (client !== null) return client;
    if (connecting === null) {
      connecting = (async () => {
        const created = createClient(options.url);
        await created.connect();
        client = created;
        return created;
      })().finally(() => {
        connecting = null;
      });
    }
    return connecting;
  }

  async function request(
    method: ElectrumChainMethod,
    ...parameters: Array<string | number>
  ): Promise<unknown> {
    const active = await ensure();
    const result = await active.request(method, ...parameters);
    if (result instanceof Error) throw result;
    return result;
  }

  return {
    async listUnspent(lockingBytecodeHex) {
      const raw = await request("blockchain.scripthash.listunspent", scripthash(lockingBytecodeHex));
      return parseUnspent(raw);
    },
    async headersTip() {
      const raw = await request("blockchain.headers.tip");
      return parseTip(raw);
    },
    async broadcast(signedHex) {
      const raw = await request("blockchain.transaction.broadcast", signedHex);
      if (typeof raw !== "string" || !/^[0-9a-f]{64}$/i.test(raw)) {
        throw new Error("Electrum rejected the broadcast: no txid returned.");
      }
      return raw.toLowerCase();
    },
    async disconnect() {
      const active = client;
      client = null;
      if (active !== null) await active.disconnect();
    },
  };
}

/** The default client: `ElectrumClient` over an `ElectrumWebSocket`. */
function defaultClientFactory(url: string): ElectrumClientLike {
  const parsed = new URL(url);
  // `ElectrumWebSocket` expects a host (no scheme); the protocol is chosen by the
  // `encrypted` option, which is what our websockify proxy fronts (WSS).
  const socket = new ElectrumWebSocket(parsed.host + parsed.pathname, {
    encrypted: parsed.protocol === "wss:",
  } as never);
  return new ElectrumClient("RecurrentPay.Cash", "1.4.3", socket as never) as unknown as ElectrumClientLike;
}

/**
 * Parse `blockchain.scripthash.listunspent` into the app's UTXO shape.
 *
 * Each entry is `{ tx_hash, tx_pos, value, height, token_data? }`. Token data is
 * `{ category, amount, nft? }` with display-order categories.
 */
export function parseUnspent(raw: unknown): ElectrumUtxo[] {
  if (!Array.isArray(raw)) {
    throw new Error("Electrum returned a malformed listunspent response.");
  }
  return raw.map((entry) => {
    const item = entry as {
      tx_hash?: unknown;
      tx_pos?: unknown;
      value?: unknown;
      height?: unknown;
      token_data?: {
        category?: unknown;
        amount?: unknown;
        nft?: { capability?: unknown; commitment?: unknown };
      } | null;
    };
    if (
      typeof item.tx_hash !== "string" ||
      !/^[0-9a-f]{64}$/i.test(item.tx_hash) ||
      typeof item.tx_pos !== "number" ||
      typeof item.value !== "number" ||
      item.value < 0
    ) {
      throw new Error("Electrum returned a malformed UTXO entry.");
    }
    const utxo: ElectrumUtxo = {
      txid: item.tx_hash.toLowerCase(),
      vout: item.tx_pos,
      satoshis: BigInt(item.value),
      height: typeof item.height === "number" ? item.height : 0,
    };
    const token = item.token_data;
    if (token !== undefined && token !== null) {
      if (typeof token.category === "string") {
        utxo.category = token.category.toLowerCase();
      }
      if (typeof token.amount === "string" || typeof token.amount === "number") {
        utxo.amount = BigInt(token.amount);
      }
      const nft = token.nft;
      if (
        nft !== undefined &&
        (nft.capability === "none" ||
          nft.capability === "mutable" ||
          nft.capability === "minting")
      ) {
        utxo.nft = {
          capability: nft.capability,
          commitment: typeof nft.commitment === "string" ? nft.commitment : "",
        };
      }
    }
    return utxo;
  });
}

/** Parse `blockchain.headers.tip` (`{ height, hex }`). */
export function parseTip(raw: unknown): ElectrumTip {
  const tip = raw as { height?: unknown; hex?: unknown };
  if (tip === null || typeof tip !== "object" || typeof tip.height !== "number") {
    throw new Error("Electrum returned a malformed headers.tip response.");
  }
  return {
    height: tip.height,
    ...(typeof tip.hex === "string" ? { header: tip.hex } : {}),
  };
}

// ---------------------------------------------------------------------------
// Tiny hex/sha256 helpers (no libauth in this module: it stays dependency-light)
// ---------------------------------------------------------------------------

function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(hex)) {
    throw new Error(`not hex: ${hex}`);
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes: readonly number[]): string {
  return bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The SHA-256 digest of a byte array. */
function sha256Hash(bytes: Uint8Array): Uint8Array {
  return Uint8Array.from(createHash("sha256").update(bytes).digest());
}
