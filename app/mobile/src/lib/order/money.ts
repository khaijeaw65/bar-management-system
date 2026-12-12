// Money arrives as a 2-decimal string ("120.00", MoneySchema). All math runs in integer satang so
// sums never drift the way floats do (web reference: app/frontend/src/lib/utils/money.ts).

export function toSatang(value: string): number {
  const [whole = '0', fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(`${fraction}00`.slice(0, 2));
}

export function fromSatang(satang: number): string {
  const sign = satang < 0 ? '-' : '';
  const abs = Math.abs(satang);
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** "1320.00" → "฿1,320.00" — string-based, so display never goes through a float. */
export function formatMoney(value: string): string {
  const [whole = '0', fraction = '00'] = value.split('.');
  const sign = whole.startsWith('-') ? '-' : '';
  const digits = sign ? whole.slice(1) : whole;
  return `${sign}฿${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction}`;
}
