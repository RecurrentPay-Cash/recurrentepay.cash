import { webConfig } from "@/lib/config";
import { createElectrumChain, type ElectrumChain } from "./client";

export * from "./client";

/**
 * The app's shared Electrum-over-WebSocket chain client.
 *
 * One connection for the whole app: reads (UTXOs, tip) and broadcasts go over the
 * same WSS socket to **our own** proxied Electrum server. Created lazily — tests
 * and server renders never open a socket.
 */
let chain: (ElectrumChain & { disconnect(): Promise<void> }) | null = null;

/** The shared chain client (connects on first use). */
export function electrumChain(): ElectrumChain & { disconnect(): Promise<void> } {
  if (chain === null) {
    chain = createElectrumChain({ url: webConfig.electrumWssUrl });
  }
  return chain;
}
