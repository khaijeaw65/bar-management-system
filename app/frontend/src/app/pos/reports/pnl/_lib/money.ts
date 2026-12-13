import { formatTHB } from "@/lib/utils/format";

const AMOUNT_RE = /^\d{1,10}(\.\d{1,2})?$/;

/** "2,800" / "2800.5" → "2800.00"; null when it is not a positive amount with at most 2 decimals. */
export function parseAmount(typed: string): string | null {
  const plain = typed.replaceAll(",", "").trim();
  if (!AMOUNT_RE.test(plain) || Number(plain) <= 0) return null;
  return Number(plain).toFixed(2);
}

/** Sums money strings in satang, so 30 rows never drift by a float. */
export function sumAmounts(amounts: readonly string[]): string {
  const satang = amounts.reduce((sum, amount) => sum + Math.round(Number(amount) * 100), 0);
  return (satang / 100).toFixed(2);
}

export const thb = (amount: string) => formatTHB(amount);
