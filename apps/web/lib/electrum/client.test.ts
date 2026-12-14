import { describe, expect, it, vi } from "vitest";
import { binToHex, hash256 } from "@bitauth/libauth";
import {
  createElectrumChain,
  parseTip,
  parseUnspent,
  scripthash,
  validateElectrumWssUrl,
} from "./client";

const OUR_ENDPOINT = "wss://electrum.recurrentpay.cash/ws";

/** A scripted Electrum client: records requests, returns canned replies. */
function fakeClient(replies: Record<string, unknown>) {
  const calls: Array<{ method: string; parameters: Array<string | number> }> = [];
  const client = {
    connect: vi.fn(async () => undefined),
    disconnect: vi.fn(async () => true),
    request: vi.fn(async (method: string, ...parameters: Array<string | number>) => {
      calls.push({ method, parameters });
      const reply = replies[method];
      if (reply === undefined) throw new Error(`unexpected method ${method}`);
      return reply;
    }),
  };
  return { client, calls };
}

describe("validateElectrumWssUrl", () => {
  it("accepts our own wss:// proxied endpoint", () => {
    expect(validateElectrumWssUrl(OUR_ENDPOINT).protocol).toBe("wss:");
    expect(validateElectrumWssUrl("ws://localhost:3002").protocol).toBe("ws:");
  });

  it("rejects a raw TCP electrum:// URL (the browser cannot open TCP)", () => {
    expect(() => validateElectrumWssUrl("electrum://electrum.imaginary.cash:50001")).toThrow(
      /WebSocket URL/,
    );
    expect(() => validateElectrumWssUrl("tcp://1.2.3.4:50001")).toThrow(/WebSocket URL/);
  });

  it("rejects a malformed URL", () => {
    expect(() => validateElectrumWssUrl("not a url")).toThrow(/not a valid URL/);
  });
});

describe("scripthash", () => {
  it("is the byte-reversed sha256 of the locking bytecode", () => {
    const lock = "76a914" + "11".repeat(20) + "88ac";
    const digest = hash256(Uint8Array.of()); // sha256(sha256(x)) — not used, just to prove
    void digest;
    const expected = binToHex(
      Uint8Array.from([...sha256Once(lock)].reverse()),
    );
    expect(scripthash(lock)).toBe(expected);
  });
});

/** Local sha256 for the fixture (independent of the module under test). */
function sha256Once(hex: string): Uint8Array {
  // A tiny synchronous implementation via hash256's first pass is not exposed by
  // libauth; compute it with Node's crypto through the same primitive the module
  // uses indirectly (both are SHA-256).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHash } = require("node:crypto");
  return Uint8Array.from(createHash("sha256").update(Buffer.from(hex, "hex")).digest());
}

describe("parseUnspent", () => {
  it("parses plain BCH UTXOs", () => {
    const utxos = parseUnspent([
      { tx_hash: "aa".repeat(32), tx_pos: 0, value: 100_000, height: 800_000 },
    ]);
    expect(utxos).toEqual([
      { txid: "aa".repeat(32), vout: 0, satoshis: 100_000n, height: 800_000 },
    ]);
  });

  it("parses a token UTXO (category display order, amount, NFT)", () => {
    const [utxo] = parseUnspent([
      {
        tx_hash: "bb".repeat(32),
        tx_pos: 1,
        value: 1000,
        height: 800_000,
        token_data: {
          category: "CC".repeat(32),
          amount: "500000",
          nft: { capability: "mutable", commitment: "ab" },
        },
      },
    ]);
    expect(utxo!.category).toBe("cc".repeat(32));
    expect(utxo!.amount).toBe(500_000n);
    expect(utxo!.nft).toEqual({ capability: "mutable", commitment: "ab" });
  });

  it("rejects a malformed entry", () => {
    expect(() => parseUnspent([{ tx_hash: "nope", tx_pos: 0, value: 1 }])).toThrow(/malformed/);
    expect(() => parseUnspent({ not: "an array" })).toThrow(/malformed/);
  });
});

describe("parseTip", () => {
  it("reads the tip height (and the header when present)", () => {
    expect(parseTip({ height: 812_345, hex: "00ff" })).toEqual({
      height: 812_345,
      header: "00ff",
    });
    expect(() => parseTip({})).toThrow(/malformed/);
  });
});

describe("createElectrumChain", () => {
  it("reads UTXOs over the WSS connection (our endpoint)", async () => {
    const { client, calls } = fakeClient({
      "blockchain.scripthash.listunspent": [
        { tx_hash: "aa".repeat(32), tx_pos: 0, value: 5000, height: 10 },
      ],
    });
    const chain = createElectrumChain({ url: OUR_ENDPOINT, createClient: () => client });
    const utxos = await chain.listUnspent("76a914" + "11".repeat(20) + "88ac");
    expect(utxos).toHaveLength(1);
    expect(calls[0]!.method).toBe("blockchain.scripthash.listunspent");
    expect(calls[0]!.parameters).toEqual([scripthash("76a914" + "11".repeat(20) + "88ac")]);
    expect(client.connect).toHaveBeenCalledTimes(1);
  });

  it("broadcasts over the SAME connection and returns the txid", async () => {
    const txid = "cd".repeat(32);
    const { client, calls } = fakeClient({
      "blockchain.transaction.broadcast": txid.toUpperCase(),
    });
    const chain = createElectrumChain({ url: OUR_ENDPOINT, createClient: () => client });
    const signed = "0100" + "00".repeat(20);
    await expect(chain.broadcast(signed)).resolves.toBe(txid);
    expect(calls).toEqual([
      { method: "blockchain.transaction.broadcast", parameters: [signed] },
    ]);
  });

  it("rejects a broadcast that does not return a txid", async () => {
    const { client } = fakeClient({
      "blockchain.transaction.broadcast": "error: dust",
    });
    const chain = createElectrumChain({ url: OUR_ENDPOINT, createClient: () => client });
    await expect(chain.broadcast("00")).rejects.toThrow(/no txid/);
  });

  it("surfaces an Electrum Error reply as a throw", async () => {
    const { client } = fakeClient({
      "blockchain.scripthash.listunspent": new Error("RPC error: script too long"),
    });
    const chain = createElectrumChain({ url: OUR_ENDPOINT, createClient: () => client });
    await expect(chain.listUnspent("76a914" + "11".repeat(20) + "88ac")).rejects.toThrow(
      /script too long/,
    );
  });

  it("refuses to point at a raw-TCP or non-WebSocket endpoint", () => {
    expect(() =>
      createElectrumChain({ url: "electrum://electrum.imaginary.cash:50001", createClient: () => ({}) as never }),
    ).toThrow(/WebSocket URL/);
  });

  it("reads the tip over the connection", async () => {
    const { client } = fakeClient({ "blockchain.headers.tip": { height: 812_345 } });
    const chain = createElectrumChain({ url: OUR_ENDPOINT, createClient: () => client });
    await expect(chain.headersTip()).resolves.toEqual({ height: 812_345 });
  });
});
