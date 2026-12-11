const DECIMAL_PATTERN = /^(\d+)(?:\.(\d+))?$/;

const MAX_QTY_BASE_THOUSANDTHS = 999_999_999_999n; // NUMERIC(12,3)
const MAX_UNIT_COST_TEN_THOUSANDTHS = 999_999_999_999n; // NUMERIC(12,4)
const MAX_RECEIPT_TOTAL_CENTS = 999_999_999_999n; // NUMERIC(12,2)

export type QtyBaseResult =
  | { ok: true; value: string }
  | { ok: false; reason: 'rounds_to_zero' | 'overflow' };

export type DecimalRangeResult =
  | { ok: true; value: string }
  | { ok: false; reason: 'overflow' };

interface ScaledDecimal {
  scaled: bigint;
  scale: number;
}

function parseNonNegative(value: string): ScaledDecimal {
  const match = DECIMAL_PATTERN.exec(value);
  if (!match) throw new Error(`Invalid non-negative decimal: ${value}`);
  const [, whole = '0', fraction = ''] = match;
  return {
    scaled: BigInt(`${whole}${fraction}`),
    scale: fraction.length,
  };
}

function parseFixedScale(value: string, scale: number): bigint {
  const parsed = parseNonNegative(value);
  if (parsed.scale > scale) {
    throw new Error(`Decimal ${value} exceeds scale ${scale}`);
  }
  return parsed.scaled * 10n ** BigInt(scale - parsed.scale);
}

function formatFixedScale(value: bigint, scale: number): string {
  const digits = value.toString().padStart(scale + 1, '0');
  const splitAt = digits.length - scale;
  return `${digits.slice(0, splitAt)}.${digits.slice(splitAt)}`;
}

function roundHalfUpToScale(scaled: bigint, currentScale: number, targetScale: number): bigint {
  if (currentScale <= targetScale) {
    return scaled * 10n ** BigInt(targetScale - currentScale);
  }
  const divisor = 10n ** BigInt(currentScale - targetScale);
  const quotient = scaled / divisor;
  const remainder = scaled % divisor;
  return remainder * 2n >= divisor ? quotient + 1n : quotient;
}

/**
 * X3 conversion (BRIEF-098 P-8, P-10 rules 11 & 12):
 * qty_base = qty_purchase * (units_per_purchase ?? 1) * (container_size ?? 1), half-up to 3 dp.
 */
export function computeQtyBaseUnits(
  qtyPurchaseUnits: string,
  unitsPerPurchase: string | null,
  containerSize: string | null,
): QtyBaseResult {
  const q = parseNonNegative(qtyPurchaseUnits);
  const upp = parseNonNegative(unitsPerPurchase ?? '1');
  const container = parseNonNegative(containerSize ?? '1');

  const product = q.scaled * upp.scaled * container.scaled;
  const totalScale = q.scale + upp.scale + container.scale;
  const thousandths = roundHalfUpToScale(product, totalScale, 3);

  if (thousandths === 0n) return { ok: false, reason: 'rounds_to_zero' };
  if (thousandths > MAX_QTY_BASE_THOUSANDTHS) return { ok: false, reason: 'overflow' };
  return { ok: true, value: formatFixedScale(thousandths, 3) };
}

/**
 * X3 unit cost per base unit (BRIEF-098 P-8, P-10 rule 12):
 * unit_cost_base = line_total / qty_base_units, half-up to 4 dp.
 */
export function computeUnitCostBase(lineTotal: string, qtyBaseUnits: string): DecimalRangeResult {
  const cents = parseFixedScale(lineTotal, 2);
  const qtyThousandths = parseFixedScale(qtyBaseUnits, 3);
  if (qtyThousandths <= 0n) throw new Error(`qtyBaseUnits must be positive: ${qtyBaseUnits}`);

  // (cents / 10^2) / (qtyThousandths / 10^3) * 10^4 = (cents * 10^5) / qtyThousandths
  const numerator = cents * 100_000n;
  const quotient = numerator / qtyThousandths;
  const remainder = numerator % qtyThousandths;
  const tenThousandths = remainder * 2n >= qtyThousandths ? quotient + 1n : quotient;

  if (tenThousandths > MAX_UNIT_COST_TEN_THOUSANDTHS) return { ok: false, reason: 'overflow' };
  return { ok: true, value: formatFixedScale(tenThousandths, 4) };
}

/** Exact BigInt sum of 2-decimal line totals checked against NUMERIC(12,2) (P-10 rule 12). */
export function sumReceiptTotal(lineTotals: readonly string[]): DecimalRangeResult {
  let totalCents = 0n;
  for (const lineTotal of lineTotals) {
    totalCents += parseFixedScale(lineTotal, 2);
  }
  if (totalCents > MAX_RECEIPT_TOTAL_CENTS) return { ok: false, reason: 'overflow' };
  return { ok: true, value: formatFixedScale(totalCents, 2) };
}

/** Normalizes a positive quantity string to 3 decimal places for storage/comparison. */
export function normalizeQtyScale3(value: string): string {
  return formatFixedScale(parseFixedScale(value, 3), 3);
}

/** Compares two non-negative 3-dp quantity strings accurately via BigInt. */
export function compareQtyScale3(left: string, right: string): -1 | 0 | 1 {
  const a = parseFixedScale(left, 3);
  const b = parseFixedScale(right, 3);
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
