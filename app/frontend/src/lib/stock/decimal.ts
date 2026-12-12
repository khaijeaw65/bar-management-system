// Decimal strings as scaled BigInts, so stock and cost maths never touch floats (BRIEF-099 P-5, P-6).
const TEN = BigInt(10);
const ZERO = BigInt(0);
const TWO = BigInt(2);

export function pow10(scale: number): bigint {
  return TEN ** BigInt(scale);
}

/** "12.5" at scale 3 → 12500n. More decimals than `scale`, or not a number → null. */
export function toScaled(value: string, scale: number): bigint | null {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match) return null;
  const [, sign = "", whole = "0", fraction = ""] = match;
  if (fraction.length > scale) return null;
  const digits = BigInt(whole) * pow10(scale) + BigInt(fraction.padEnd(scale, "0") || "0");
  return sign === "-" ? -digits : digits;
}

/** 420000n at scale 3 → "420" · 1500n → "1.5" (trailing zeros trimmed). */
export function fromScaled(value: bigint, scale: number): string {
  const negative = value < ZERO;
  const abs = negative ? -value : value;
  const whole = (abs / pow10(scale)).toString();
  const fraction = (abs % pow10(scale)).toString().padStart(scale, "0").replace(/0+$/, "");
  const text = fraction ? `${whole}.${fraction}` : whole;
  return negative ? `-${text}` : text;
}

/** n ÷ d rounded half away from zero (d > 0). */
export function divRoundHalfUp(n: bigint, d: bigint): bigint {
  const negative = n < ZERO;
  const abs = negative ? -n : n;
  const rounded = (abs * TWO + d) / (d * TWO);
  return negative ? -rounded : rounded;
}

/** Fixed decimals, like money: 6950n at scale 2 → "69.50". */
export function toFixedScaled(value: bigint, scale: number): string {
  const negative = value < ZERO;
  const abs = negative ? -value : value;
  const text = `${(abs / pow10(scale)).toString()}.${(abs % pow10(scale)).toString().padStart(scale, "0")}`;
  return negative ? `-${text}` : text;
}
