import { divRoundHalfUp, fromScaled, pow10, toFixedScaled, toScaled } from "./decimal";

// BRIEF-106 P-3 … P-5 maths on decimal strings from the API: quantities at scale 3, costs at scale 4, ฿ at scale 2.
const ZERO = BigInt(0);

// The contract fixes every decimal's format; one that does not parse is a broken response, not a value to guess.
/** An API quantity at scale 3; throws on an unreadable one. */
export function scaledQty(value: string): bigint {
  const parsed = toScaled(value, 3);
  if (parsed === null) throw new Error(`unreadable quantity: ${value}`);
  return parsed;
}

function cost(value: string): bigint {
  const parsed = toScaled(value, 4);
  if (parsed === null) throw new Error(`unreadable cost: ${value}`);
  return parsed;
}

/** a − b, trimmed ("270.000" − "40.000" → "230"). */
export function subtractQty(a: string, b: string): string {
  return fromScaled(scaledQty(a) - scaledQty(b), 3);
}

/** Σ values, trimmed. */
export function sumQty(values: readonly string[]): string {
  return fromScaled(values.reduce((total, value) => total + scaledQty(value), ZERO), 3);
}

/** count × size, trimmed (3 × "700.000" → "2100"). */
export function timesQty(count: number, size: string): string {
  return fromScaled(scaledQty(size) * BigInt(count), 3);
}

export function isPositiveQty(value: string): boolean {
  return scaledQty(value) > ZERO;
}

export function compareQty(a: string, b: string): number {
  const diff = scaledQty(a) - scaledQty(b);
  if (diff === ZERO) return 0;
  return diff > ZERO ? 1 : -1;
}

/** Whole percent of part ÷ whole, half up; null when whole ≤ 0 (P-3, P-5: recomputed, never the API pct). */
export function lossPct(part: string, whole: string): number | null {
  const base = scaledQty(whole);
  if (base <= ZERO) return null;
  return Number(divRoundHalfUp(scaledQty(part) * BigInt(100), base));
}

/** qty × averageCost → ฿ at 2 decimals, half up ("40" × "1.5000" → "60.00"). A missing cost counts 0. */
export function valueOf(quantity: string, averageCost: string | null | undefined): string {
  if (averageCost === null || averageCost === undefined) return "0.00";
  return toFixedScaled(divRoundHalfUp(scaledQty(quantity) * cost(averageCost), pow10(5)), 2);
}

/** Σ money strings at 2 decimals. */
export function sumMoney(values: readonly string[]): string {
  const total = values.reduce((sum, value) => {
    const parsed = toScaled(value, 2);
    if (parsed === null) throw new Error(`unreadable amount: ${value}`);
    return sum + parsed;
  }, ZERO);
  return toFixedScaled(total, 2);
}
