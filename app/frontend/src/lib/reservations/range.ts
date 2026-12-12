import { addDays, businessToday } from "@/lib/utils/business-date";

// BRIEF-116 P-2: the list reads one business-day range; instants carry +07:00 (Asia/Bangkok has no DST).
export type BookingRange = "today" | "week" | "month";

export interface RangeBounds {
  /** YYYY-MM-DD business date the range starts on. */
  date: string;
  from: string;
  to: string;
}

/** A business date + the venue cut-off as an ISO instant: ("2026-12-10", "06:00") → "2026-12-10T06:00:00+07:00". */
export function businessInstant(date: string, cutoff: string): string {
  return `${date}T${cutoff.slice(0, 5)}:00+07:00`;
}

/** "2026-12-10" → "2027-01-01". A malformed business date throws rather than becoming some month. */
export function firstOfNextMonth(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(day.getTime())) throw new RangeError(`Not a business date: ${date}`);
  return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
}

/** วันนี้ = [today, +1 day) · 7 วัน = [today, +7 days) · เดือนนี้ = [1st of this month, 1st of next month). */
export function rangeBounds(range: BookingRange, now: Date, cutoff: string): RangeBounds {
  const today = businessToday(now, cutoff);
  if (range === "today") return { date: today, from: businessInstant(today, cutoff), to: businessInstant(addDays(today, 1), cutoff) };
  if (range === "week") return { date: today, from: businessInstant(today, cutoff), to: businessInstant(addDays(today, 7), cutoff) };
  const first = `${today.slice(0, 7)}-01`;
  return { date: today, from: businessInstant(first, cutoff), to: businessInstant(firstOfNextMonth(first), cutoff) };
}
