import { fromSatang, toSatang } from '../../../common/money.js';

// Integer satang only (BRIEF-109 P-7): common/money.ts truncates and has no division.

/** Mean of non-negative amounts, rounded half up to the satang; null when there is none. */
export function averageMoney(amounts: readonly string[]): string | null {
  if (amounts.length === 0) return null;
  const total = amounts.reduce((sum, amount) => sum + toSatang(amount), 0);
  return fromSatang(Math.floor((2 * total + amounts.length) / (2 * amounts.length)));
}

/** a − b (− c …) as signed money; zero is "0.00", never "-0.00". */
export function subtractMoney(from: string, ...amounts: readonly string[]): string {
  const satang = amounts.reduce((rest, amount) => rest - toSatang(amount), toSatang(from));
  return fromSatang(satang === 0 ? 0 : satang);
}

/** (revenue − average) × 100 / average to one decimal, half away from zero; null when average is 0. */
export function percentAgainst(difference: string, average: string): string | null {
  const base = toSatang(average);
  if (base <= 0) return null;
  const diff = toSatang(difference);
  const tenths = Math.floor((2 * Math.abs(diff) * 1000 + base) / (2 * base));
  const sign = diff < 0 && tenths > 0 ? '-' : '';
  return `${sign}${Math.trunc(tenths / 10)}.${tenths % 10}`;
}
