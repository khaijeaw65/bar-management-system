import { divRoundHalfUp, fromScaled, pow10, toFixedScaled, toScaled } from "@/lib/stock/decimal";

// P-7: money and quantity maths on scaled BigInts — the contract allows 9-digit quantities and 10-digit prices, past
// 2^53, so no float ever touches them. Quantities at scale 3, money at scale 2, average cost at scale 4.
const ZERO = BigInt(0);

/** A typed quantity as the contract wants it: "1", "2.5" (no trailing zeros), or null when not a number ≥ 0. */
export function qtyInput(value: string): string | null {
  const scaled = toScaled(value, 3);
  return scaled === null || scaled < ZERO ? null : fromScaled(scaled, 3);
}

/** A typed price as the contract wants it: "9480.00", or null when not a number ≥ 0 with ≤ 2 decimals. */
export function moneyInput(value: string): string | null {
  const scaled = toScaled(value.replaceAll(",", ""), 2);
  return scaled === null || scaled < ZERO ? null : toFixedScaled(scaled, 2);
}

/** round_half_up(qty × price) at scale 2; null when either side is not a number. */
export function lineTotal(qty: string, price: string): string | null {
  const q = toScaled(qty, 3);
  const p = toScaled(price.replaceAll(",", ""), 2);
  if (q === null || p === null) return null;
  return toFixedScaled(divRoundHalfUp(q * p, pow10(3)), 2);
}

/** Σ money strings at scale 2 (entries that are not money are skipped by the caller). */
export function sumMoney(values: readonly string[]): string {
  return toFixedScaled(values.reduce((total, value) => total + (toScaled(value, 2) ?? ZERO), ZERO), 2);
}

/** P-5 prefill: averageCost (scale 4) × (unitsPerPurchase ?? 1) × (containerSize ?? 1), half-up to 2 dp. */
export function prefillPrice(item: { averageCost?: string | null; unitsPerPurchase: string | null; containerSize: string | null }): string {
  if (item.averageCost === null || item.averageCost === undefined) return "";
  const cost = toScaled(item.averageCost, 4);
  const per = toScaled(item.unitsPerPurchase ?? "1", 3);
  const size = toScaled(item.containerSize ?? "1", 3);
  if (cost === null || per === null || size === null) return "";
  // scale 4 × 3 × 3 = 10 → down to 2
  return toFixedScaled(divRoundHalfUp(cost * per * size, pow10(8)), 2);
}

/** qty × factor (both scale 3) as a trimmed quantity: "= 12 ขวด". */
export function multiplyQty(qty: string, factor: string): string | null {
  const q = toScaled(qty, 3);
  const f = toScaled(factor, 3);
  if (q === null || f === null) return null;
  return fromScaled(divRoundHalfUp(q * f, pow10(3)), 3);
}

/** left − right on quantities (scale 3), trimmed; null when either is not a number. */
export function subtractQty(left: string, right: string): string | null {
  const l = toScaled(left, 3);
  const r = toScaled(right, 3);
  return l === null || r === null ? null : fromScaled(l - r, 3);
}

/** −1 / 0 / 1 for quantities (scale 3); null when either is not a number. */
export function compareQty(left: string, right: string): number | null {
  const l = toScaled(left, 3);
  const r = toScaled(right, 3);
  if (l === null || r === null) return null;
  return l === r ? 0 : l < r ? -1 : 1;
}

/** "+฿120.00" / "−฿120.00" between two prices, or null when equal or either is missing. */
export function priceDelta(price: string, expected: string | null): { sign: "+" | "−"; amount: string } | null {
  if (expected === null) return null;
  const p = toScaled(price.replaceAll(",", ""), 2);
  const e = toScaled(expected, 2);
  if (p === null || e === null || p === e) return null;
  return { sign: p > e ? "+" : "−", amount: toFixedScaled(p > e ? p - e : e - p, 2) };
}

/** A stored quantity ("12.000") without trailing zeros. */
export function trimQty(value: string): string {
  const scaled = toScaled(value, 3);
  return scaled === null ? value : fromScaled(scaled, 3);
}

/** Whether a quantity string is a number > 0. */
export function isPositiveQty(value: string): boolean {
  const scaled = toScaled(value, 3);
  return scaled !== null && scaled > ZERO;
}
