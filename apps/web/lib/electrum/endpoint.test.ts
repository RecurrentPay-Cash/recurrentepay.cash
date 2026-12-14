import { describe, expect, it } from "vitest";
import {
  LOCAL_ELECTRUM_WSS_URL,
  isOwnElectrumEndpoint,
  resolveElectrumWssUrl,
} from "./endpoint";

describe("resolveElectrumWssUrl", () => {
  it("defaults to our own local websockify proxy", () => {
    expect(resolveElectrumWssUrl({})).toBe(LOCAL_ELECTRUM_WSS_URL);
    expect(isOwnElectrumEndpoint(resolveElectrumWssUrl({}))).toBe(true);
  });

  it("takes our own proxied endpoint from the env", () => {
    const url = resolveElectrumWssUrl({
      NEXT_PUBLIC_ELECTRUM_WSS_URL: "wss://electrum.recurrentpay.cash/ws",
    });
    expect(url).toBe("wss://electrum.recurrentpay.cash/ws");
    expect(isOwnElectrumEndpoint(url)).toBe(true);
  });

  it("never resolves to a public third-party Electrum-WS endpoint by default", () => {
    const url = resolveElectrumWssUrl({});
    expect(url).not.toMatch(/imaginary\.cash|electroncash|bch\.lu/);
  });
});

describe("isOwnElectrumEndpoint", () => {
  it("accepts our own host(s)", () => {
    expect(isOwnElectrumEndpoint("wss://electrum.recurrentpay.cash")).toBe(true);
    expect(isOwnElectrumEndpoint("ws://127.0.0.1:50002")).toBe(true);
  });

  it("flags a public external endpoint", () => {
    expect(isOwnElectrumEndpoint("wss://electrum.imaginary.cash:50004")).toBe(false);
  });
});
