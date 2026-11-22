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

  it("defaults an unknown network to mainnet", () => {
    expect(resolveConfig({ NEXT_PUBLIC_BCH_NETWORK: "moon" }).network).toBe(
      "mainnet",
    );
    expect(resolveConfig({}).network).toBe("mainnet");
  });
});
