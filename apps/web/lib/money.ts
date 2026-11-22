import { UnitKey } from "./units";

/**
 * A value in a display unit, optionally with an equivalent in another unit
 * (e.g. settlement BCH with an approximate USD/XAU value).
 */
export interface MoneyValue {
  minor: bigint | number | string;
  unit: UnitKey;
  equivalent?: { minor: bigint | number | string; unit: UnitKey };
}