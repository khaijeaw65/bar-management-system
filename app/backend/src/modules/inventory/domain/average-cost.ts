export interface IAverageCostInput {
  currentQty: string;
  currentAvgCost: string | null;
  incomingQty: string;
  incomingUnitCost: string;
}

const DECIMAL_PATTERN = /^(-?)(\d+)(?:\.(\d+))?$/;

function parseFixedScale(value: string, scale: number): bigint {
  const match = DECIMAL_PATTERN.exec(value);
  if (!match) throw new Error(`Invalid decimal value: ${value}`);
  const [, sign, whole = '0', fraction = ''] = match;
  if (fraction.length > scale) {
    throw new Error(`Decimal ${value} exceeds scale ${scale}`);
  }
  const scaled = BigInt(`${whole}${fraction.padEnd(scale, '0')}`);
  return sign === '-' ? -scaled : scaled;
}

function formatFixedScale(value: bigint, scale: number): string {
  const sign = value < 0n ? '-' : '';
  const magnitude = value < 0n ? -value : value;
  const digits = magnitude.toString().padStart(scale + 1, '0');
  const splitAt = digits.length - scale;
  return `${sign}${digits.slice(0, splitAt)}.${digits.slice(splitAt)}`;
}

/**
 * X4 weighted average cost (BRIEF-098 P-4):
 * - q_old > 0 and avg_old !== null → (q_old * avg_old + q_in * c_in) / (q_old + q_in)
 * - otherwise (q_old <= 0 or avg_old === null) → c_in
 * Exact BigInt arithmetic, half-up to 4 decimal places.
 */
export function computeWeightedAverageCost(input: IAverageCostInput): string {
  const qOld = parseFixedScale(input.currentQty, 3);
  const qIn = parseFixedScale(input.incomingQty, 3);
  const cIn = parseFixedScale(input.incomingUnitCost, 4);

  if (qIn <= 0n) throw new Error(`Incoming quantity must be positive: ${input.incomingQty}`);
  if (qOld <= 0n || input.currentAvgCost === null) {
    return formatFixedScale(cIn, 4);
  }

  const avgOld = parseFixedScale(input.currentAvgCost, 4);
  const numerator = qOld * avgOld + qIn * cIn;
  const denominator = qOld + qIn;
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  const rounded = remainder * 2n >= denominator ? quotient + 1n : quotient;
  return formatFixedScale(rounded, 4);
}

/**
 * Inverse weighted average cost (BRIEF-104 P-5):
 * - q_rest = q_now - q_in; when q_rest > 0 and avg_now !== null and numerator >= 0 -> rounded 4 dp half-up
 * - otherwise (q_rest <= 0, avg_now === null, or numerator < 0 before rounding) -> keep avg_now.
 */
export function reverseWeightedAverageCost(input: IAverageCostInput): string | null {
  const qNow = parseFixedScale(input.currentQty, 3);
  const qIn = parseFixedScale(input.incomingQty, 3);
  const cIn = parseFixedScale(input.incomingUnitCost, 4);

  if (qIn <= 0n) throw new Error(`Reversed quantity must be positive: ${input.incomingQty}`);
  const qRest = qNow - qIn;
  if (qRest <= 0n || input.currentAvgCost === null) {
    return input.currentAvgCost;
  }

  const avgNow = parseFixedScale(input.currentAvgCost, 4);
  const numerator = qNow * avgNow - qIn * cIn;
  if (numerator < 0n) {
    return input.currentAvgCost;
  }

  const quotient = numerator / qRest;
  const remainder = numerator % qRest;
  const rounded = remainder * 2n >= qRest ? quotient + 1n : quotient;
  return formatFixedScale(rounded, 4);
}
