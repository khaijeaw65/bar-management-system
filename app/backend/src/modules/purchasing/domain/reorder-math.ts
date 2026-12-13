// BRIEF-113 P-3 (DR-054): BigInt thousandths maths for suggested purchase quantity.
// per = units_per_purchase ?? container_size ?? 1
// need = 2 × threshold − max(on_hand, 0); null threshold or need ≤ 0 → 1; else ceil(need ÷ per), min 1.

const SCALE = 1_000n;
const ZERO = 0n;
const ONE = 1n;

export interface ISuggestedQtyInput {
  quantityOnHand: string;
  lowStockThreshold: string | null;
  unitsPerPurchase: string | null;
  containerSize: string | null;
}

function parseThousandths(value: string): bigint {
  const trimmed = value.trim();
  const isNegative = trimmed.startsWith('-');
  const unsigned = isNegative ? trimmed.slice(1) : trimmed;
  const [wholePart = '0', fracPart = ''] = unsigned.split('.');
  const padded = fracPart.slice(0, 3).padEnd(3, '0');
  const scaled = BigInt(wholePart || '0') * SCALE + BigInt(padded);
  return isNegative ? -scaled : scaled;
}

function baseUnitsPerOrderUnit(input: Pick<ISuggestedQtyInput, 'unitsPerPurchase' | 'containerSize'>): bigint {
  const raw = input.unitsPerPurchase ?? input.containerSize;
  if (raw === null) return SCALE;
  const parsed = parseThousandths(raw);
  return parsed > ZERO ? parsed : SCALE;
}

export function computeSuggestedQty(input: ISuggestedQtyInput): string {
  if (input.lowStockThreshold === null) return '1.000';
  const threshold = parseThousandths(input.lowStockThreshold);
  const onHand = parseThousandths(input.quantityOnHand);
  const effectiveOnHand = onHand > ZERO ? onHand : ZERO;
  const need = 2n * threshold - effectiveOnHand;
  if (need <= ZERO) return '1.000';
  const per = baseUnitsPerOrderUnit(input);
  const units = (need + per - ONE) / per;
  const clamped = units < ONE ? ONE : units;
  return `${clamped.toString()}.000`;
}
