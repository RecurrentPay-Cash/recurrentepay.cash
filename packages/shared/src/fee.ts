/**
 * Fee constants (task 7.5, add-app-side-tx task 1.4).
 *
 * `perPeriodFee(x) = max(x · SERVICE_FEE_PERCENT / 100, MIN_FEE_PER_PERIOD)` is
 * owned by the contract (`packages/contracts/src/constants.ts`) and re-exported
 * from `./commitment.ts`. `settle()` already computes the per-settle fee; this
 * module re-exports the per-period helper for off-chain callers.
 *
 * `FEE_RATE` is the BCH network fee rate for **network** fees (not the protocol
 * fee): the BCH standard 1 sat/byte. It is the single constant the shared tx
 * builder uses (design.md add-app-side-tx § Fee — a named constant, no
 * server-side fee estimate). The change decision is delegated to CashScript's
 * `addBchChangeOutputIfNeeded({ to, feeRate })` so the app and the txserver
 * produce identical tx/change/fee.
 */
export { perPeriodFee } from './commitment.js';

/** The BCH standard network fee rate in satoshis per byte. */
export const FEE_RATE = 1;
