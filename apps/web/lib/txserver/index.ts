import { webConfig } from "@/lib/config";
import { TxServerClient } from "./client";

export * from "./client";
export * from "./types";

/**
 * The shared txserver client. A single instance keeps the session token in one
 * place (the session store also mirrors it to `localStorage`).
 */
export const txserver = new TxServerClient({ baseUrl: webConfig.txserverUrl });
