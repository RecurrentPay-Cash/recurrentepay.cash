/**
 * The platform's proxied Electrum endpoint (add-app-side-tx task 2.1, § D2).
 *
 * The app reads UTXOs/tip and broadcasts over an **Electrum-over-WebSocket**
 * connection. Browsers cannot open raw TCP, so our Fulcrum's TCP port is fronted
 * by `websockify` (see `docker-compose.yml`), which turns the same Electrum
 * protocol into a WebSocket. This module owns the URL wiring so a misconfigured
 * deployment fails loudly instead of silently trusting a third party.
 *
 * **Our server only.** There is no list of public/external Electrum-WS endpoints
 * and no fallback: the URL must come from `NEXT_PUBLIC_ELECTRUM_WSS_URL` (or the
 * local dev default below, which also points at our own websockify proxy).
 */
import { resolveConfig } from "@/lib/config";

/** The local dev websockify proxy in front of our own Fulcrum. */
export const LOCAL_ELECTRUM_WSS_URL = "ws://localhost:50003";

/**
 * Resolve the Electrum-over-WSS endpoint from an env-like record.
 *
 * Kept pure (no `process.env` access) so it is unit-testable. A value that is not
 * a `ws:`/`wss:` URL is returned verbatim — `validateElectrumWssUrl` then rejects
 * it on first use rather than falling back to any external endpoint.
 */
export function resolveElectrumWssUrl(env: Record<string, string | undefined>): string {
  return resolveConfig(env).electrumWssUrl;
}

/**
 * True when the endpoint points at our own server rather than a public third
 * party. The platform configures its own proxied endpoint; this guard exists so a
 * future "handy" public default cannot slip in unnoticed.
 */
export function isOwnElectrumEndpoint(url: string): boolean {
  const parsed = new URL(url);
  const host = parsed.hostname.toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.endsWith(".recurrentpay.cash")
  );
}
