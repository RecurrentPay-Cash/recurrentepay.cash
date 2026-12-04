/**
 * Display denominations.
 *
 * A subscription has an **on-chain asset** (BCH, or a CashToken such as PUSD) and a
 * **display unit**. They can differ:
 * - Token subs show in the token unit (PUSD / MUSD).
 * - Oracle subs settle in BCH but their terms/balance are denominated in the oracle's
 *   underlying unit — USD for a fiat-denominated sub, XAU for a gold sub.
 *
 * Amounts are integer minor units of the display unit. CashTokens carry no decimals
 * on-chain; the accepted tokens use 2 (last two digits are the fraction). Decimals for
 * oracle underlyings (USD/XAU) are display conventions, not on-chain.
 */
export type UnitKey = "BCH" | "PUSD" | "MUSD" | "USD" | "XAU";

export interface UnitInfo {
  symbol: string;
  decimals: number;
}

export const UNITS: Record<UnitKey, UnitInfo> = {
  BCH: { symbol: "BCH", decimals: 8 },
  PUSD: { symbol: "PUSD", decimals: 2 },
  MUSD: { symbol: "MUSD", decimals: 2 },
  USD: { symbol: "USD", decimals: 2 },
  XAU: { symbol: "XAU", decimals: 4 },
};

function toBigInt(minor: bigint | number | string): bigint {
  if (typeof minor === "bigint") return minor;
  if (typeof minor === "number") {
    return Number.isFinite(minor) ? BigInt(Math.trunc(minor)) : 0n;
  }
  try {
    return BigInt(minor);
  } catch {
    return 0n;
  }
}

/** Format an integer minor-unit amount as a decimal string for the given unit. */
export function formatMinor(
  minor: bigint | number | string,
  unit: UnitKey,
): string {
  const decimals = UNITS[unit].decimals;
  let value = toBigInt(minor);
  const negative = value < 0n;
  if (negative) value = -value;

  const base = 10n ** BigInt(decimals);
  const whole = value / base;
  const frac = value % base;
  const wholeStr = whole.toLocaleString("en-US");
  const fracStr =
    decimals > 0 ? "." + frac.toString().padStart(decimals, "0") : "";

  return `${negative ? "-" : ""}${wholeStr}${fracStr}`;
}

/** Parse a human decimal string ("10.00") into minor units for the given unit. */
export function parseToMinor(input: string, unit: UnitKey): bigint {
  const decimals = UNITS[unit].decimals;
  const cleaned = input.replace(/[^\d.]/g, "");
  if (!cleaned) return 0n;
  const [whole = "0", frac = ""] = cleaned.split(".");
  const padded = (frac + "0".repeat(decimals)).slice(0, decimals);
  const digits = (whole || "0") + padded;
  try {
    return BigInt(digits);
  } catch {
    return 0n;
  }
}