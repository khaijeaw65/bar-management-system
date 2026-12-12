// Bangkok business dates (BRIEF-106 P-6, moved from app/pos/reports/period.ts so stock and reports share one rule).
const DAY_MS = 24 * 3600 * 1000;
// Asia/Bangkok has no DST, so the business day is a fixed shift — same rule as the backend's businessDate().
const BANGKOK_OFFSET_MS = 7 * 3600 * 1000;

/** Today's business date (YYYY-MM-DD) for a venue whose day ends at `cutoff` (HH:MM[:SS]). */
export function businessToday(now: Date, cutoff: string): string {
  const [hours = 0, minutes = 0] = cutoff.split(":").map(Number);
  const shifted = now.getTime() + BANGKOK_OFFSET_MS - (hours * 60 + minutes) * 60_000;
  return new Date(shifted).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

const shortDate = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "UTC" });
const dayOnly = new Intl.DateTimeFormat("th-TH", { day: "numeric", timeZone: "UTC" });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Bangkok" });

/** "2026-11-08" → "8 พ.ย." */
export function formatShortDate(date: string): string {
  return shortDate.format(new Date(`${date}T00:00:00Z`));
}

/** An inclusive range: "6–12 ธ.ค." in one month, "28 พ.ย.–4 ธ.ค." across months, "8 พ.ย." for one day. */
export function formatDateRange(from: string, to: string): string {
  if (from === to) return formatShortDate(from);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${dayOnly.format(new Date(`${from}T00:00:00Z`))}–${formatShortDate(to)}`;
  return `${formatShortDate(from)}–${formatShortDate(to)}`;
}

/** An ISO instant's Bangkok date: "8 พ.ย." (BRIEF-108 P-4). */
export function formatInstantDate(iso: string): string {
  return formatShortDate(new Date(new Date(iso).getTime() + BANGKOK_OFFSET_MS).toISOString().slice(0, 10));
}

/** An ISO instant's Bangkok clock: "18:05" (BRIEF-108 P-6, P-8). */
export function formatInstantClock(iso: string): string {
  return clock.format(new Date(iso));
}

/** An ISO instant in Bangkok: "8 พ.ย. 18:05" (BRIEF-106 P-5). */
export function formatShortDateTime(iso: string): string {
  return `${formatInstantDate(iso)} ${formatInstantClock(iso)}`;
}
