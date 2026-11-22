import { describe, expect, it, vi } from "vitest";
import {
  ApiError,
  SESSION_STORAGE_KEY,
  TxServerClient,
  createLocalSessionStore,
  toRawInput,
  toRawTokenInput,
} from "./client";
import type { WalletUtxo } from "./types";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    dump: () => map,
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function clientWith(fetchImpl: typeof fetch, storage = memoryStorage()) {
  return {
    client: new TxServerClient({
      baseUrl: "http://tx.test/",
      fetchImpl,
      sessionStore: createLocalSessionStore(storage),
    }),
    storage,
  };
}

describe("TxServerClient", () => {
  it("strips a trailing slash from the base URL and resolves paths", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, []));
    const { client } = clientWith(fetchImpl as unknown as typeof fetch);
    await client.listNotifications();
    expect(fetchImpl).toHaveBeenCalledWith(
      "http://tx.test/notifications",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("persists a session and sends it as a bearer token", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return jsonResponse(200, [{ id: 1 }]);
    });
    const { client, storage } = clientWith(fetchImpl as unknown as typeof fetch);

    // First call: no token yet.
    await client.listNotifications();
    expect(storage.getItem(SESSION_STORAGE_KEY)).toBeNull();

    // Session exchange stores the token.
    fetchImpl.mockResolvedValueOnce(
      jsonResponse(200, { token: "abc", pkh: "11", expiresAt: 9999999999 }),
    );
    await client.createSession({
      pkh: "11",
      challenge: "c",
      signedTransaction: "aa",
    });
    expect(storage.getItem(SESSION_STORAGE_KEY)).toContain("abc");

    calls.length = 0;
    await client.listNotifications();
    expect(calls[0].init.headers).toMatchObject({
      authorization: "Bearer abc",
      accept: "application/json",
    });
  });

  it("builds list-subscription filters into the query string", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, []));
    const { client } = clientWith(fetchImpl as unknown as typeof fetch);
    await client.listSubscriptions({
      role: "supporter",
      state: "paused",
      channel: "2",
    });
    const url = (fetchImpl.mock.calls[0] as unknown[])[0] as string;
    expect(url).toContain("role=supporter");
    expect(url).toContain("state=paused");
    expect(url).toContain("channel=2");
  });

  it("maps a non-2xx response to ApiError with the server message", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(401, { statusCode: 401, message: "invalid or expired session" }),
    );
    const { client } = clientWith(fetchImpl as unknown as typeof fetch);
    await expect(client.listNotifications()).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
      message: "invalid or expired session",
    });
    await expect(client.listNotifications()).rejects.toBeInstanceOf(ApiError);
  });

  it("joins an array-valued message", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(400, { message: ["pkh is required", "bad input"] }),
    );
    const { client } = clientWith(fetchImpl as unknown as typeof fetch);
    await expect(client.listNotifications()).rejects.toThrow(
      "pkh is required, bad input",
    );
  });

  it("reports isAuthenticated only for a future expiry", async () => {
    const store = createLocalSessionStore(memoryStorage());
    store.set({ token: "t", pkh: "p", expiresAt: 100 });
    expect(store.get()).toEqual({ token: "t", pkh: "p", expiresAt: 100 });
    const client = new TxServerClient({
      baseUrl: "http://tx.test",
      fetchImpl: (async () => jsonResponse(200, [])) as unknown as typeof fetch,
      sessionStore: store,
    });
    expect(client.isAuthenticated(99)).toBe(true);
    expect(client.isAuthenticated(101)).toBe(false);
  });

  it("requests a signed-challenge transaction with the candidate addresses", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, {
        challenge: "c",
        unsignedHex: "00",
        sourceOutputs: [],
        inputIndex: 0,
        addressIndex: 2,
        expiresAt: 1,
      }),
    );
    const { client } = clientWith(fetchImpl as unknown as typeof fetch);
    await client.createChallenge({
      pkh: "ab",
      addresses: [{ address: "bchtest:q", index: 2 }],
    });
    const body = JSON.parse(
      ((fetchImpl.mock.calls[0] as unknown[])[1] as RequestInit).body as string,
    );
    expect(body).toEqual({
      pkh: "ab",
      addresses: [{ address: "bchtest:q", index: 2 }],
    });
  });

  it("normalizes a wallet UTXO into a raw input", () => {
    const utxo: WalletUtxo = {
      txid: "aa",
      vout: 1,
      satoshis: "1000",
      lockingBytecode: "76a914...88ac",
      address: "bchtest:q",
    };
    expect(toRawInput(utxo)).toEqual({
      txid: "aa",
      vout: 1,
      satoshis: "1000",
      lockingBytecode: "76a914...88ac",
    });
    const tokenUtxo: WalletUtxo = {
      ...utxo,
      token: { category: "cc", amount: "500" },
    };
    expect(toRawTokenInput(tokenUtxo)).toMatchObject({
      category: "cc",
      amount: "500",
    });
  });

  it("throws when a token input is derived from a non-token UTXO", () => {
    expect(() =>
      toRawTokenInput({
        txid: "aa",
        vout: 0,
        satoshis: "1",
        lockingBytecode: "x",
        address: "y",
      }),
    ).toThrow(/no token/);
  });

  it("marks one notification read and all notifications read", async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (url: string) => {
      calls.push(url);
      return jsonResponse(200, { id: 7, unread: false });
    });
    const { client } = clientWith(fetchImpl as unknown as typeof fetch);
    await client.markNotificationRead(7);
    await client.markAllNotificationsRead();
    expect(calls).toEqual([
      "http://tx.test/notifications/7/read",
      "http://tx.test/notifications/read-all",
    ]);
  });

  it("reads and writes the channel auto-cancel policy", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return jsonResponse(200, {
        thresholdPeriods: 3,
        graceSeconds: 0,
        enabled: true,
      });
    });
    const { client } = clientWith(fetchImpl as unknown as typeof fetch);
    await client.channelAutoCancelPolicy();
    await client.setChannelAutoCancelPolicy({
      thresholdPeriods: 3,
      graceSeconds: 0,
      enabled: true,
    });
    expect(calls[0]?.url).toBe("http://tx.test/offchain/channel/auto-cancel");
    expect(calls[1]?.init.method).toBe("PUT");
  });
});
