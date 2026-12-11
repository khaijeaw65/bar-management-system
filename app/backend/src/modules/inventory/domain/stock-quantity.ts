// BRIEF-087 P-8: stock maths in integer thousandths of a base unit, never floating point —
// 0.1 + 0.2 style drift would leave a ledger that no longer sums to quantity_on_hand.
// No range check on purpose: a value past NUMERIC(12,3) fails in Postgres (22003) and rolls back.
const QUANTITY_PATTERN = /^(-?)(\d+)(?:\.(\d{1,3}))?$/;

export function toThousandths(quantity: string): number {
  const match = QUANTITY_PATTERN.exec(quantity);
  if (!match) throw new Error(`Not a stock quantity: ${quantity}`);
  const [, sign, whole = '0', fraction = ''] = match;
  const magnitude = Number(whole) * 1000 + Number(fraction.padEnd(3, '0'));
  return sign === '-' ? -magnitude : magnitude;
}

export function fromThousandths(thousandths: number): string {
  if (!Number.isInteger(thousandths)) throw new Error(`Not a whole number of thousandths: ${thousandths}`);
  const magnitude = Math.abs(thousandths);
  const sign = thousandths < 0 ? '-' : '';
  const fraction = String(magnitude % 1000).padStart(3, '0');
  return `${sign}${Math.floor(magnitude / 1000)}.${fraction}`;
}
