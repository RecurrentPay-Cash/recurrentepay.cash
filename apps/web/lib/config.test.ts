import { describe, expect, it } from "vitest";
import { resolveConfig } from "./config";

describe("resolveConfig", () => {
  it("defaults the txserver URL to localhost when unset", () => {
    expect(resolveConfig({}).txserverUrl).toBe("http://localhost:3001");
  });

  it("strips trailing slashes from the base URL", () => {
    expect(
      resolveConfig({ NEXT_PUBLIC_TXSERVER_URL: "https://api.example.com/" })
        .txserverUrl,
    ).toBe("https://api.example.com");
  });

  it("falls back to localhost for an empty/whitespace URL", () => {
    expect(resolveConfig({ NEXT_PUBLIC_TXSERVER_URL: "   " }).txserverUrl).toBe(
      "http://localhost:3001",
    );
  });

  it("parses a known network", () => {
    expect(
      resolveConfig({ NEXT_PUBLIC_BCH_NETWORK: "testnet" }).network,
    ).toBe("testnet");
  });

  it("defaults the Electrum WSS URL to the local websockify proxy", () => {
    expect(resolveConfig({}).electrumWssUrl).toBe("ws://localhost:50003");
  });

  it("takes our own proxied Electrum WSS endpoint from the env", () => {
    expect(
      resolveConfig({ NEXT_PUBLIC_ELECTRUM_WSS_URL: "wss://electrum.recurrentpay.cash" })
        .electrumWssUrl,
    ).toBe("wss://electrum.recurrentpay.cash");
  });

  it("keeps a misconfigured Electrum URL verbatim so the client fails loudly", () => {
    expect(
      resolveConfig({ NEXT_PUBLIC_ELECTRUM_WSS_URL: "tcp://chipnet.imaginary.cash:50001" })
        .electrumWssUrl,
    ).toBe("tcp://chipnet.imaginary.cash:50001");
  });

  it("defaults an unknown network to mainnet", () => {
    expect(resolveConfig({ NEXT_PUBLIC_BCH_NETWORK: "moon" }).network).toBe(
      "mainnet",
    );
    expect(resolveConfig({}).network).toBe("mainnet");
  });
});
