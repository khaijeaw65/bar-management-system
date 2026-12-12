import { businessToday } from "@/lib/utils/business-date";

// P-8: the calendar date in Asia/Bangkok — the API's overdue rule (receipt.sql.ts:55), not the venue's cutoff.
const BANGKOK_OFFSET_MS = 7 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;

export function bangkokToday(now: Date = new Date()): string {
  return businessToday(now, "00:00");
}

/** The Bangkok YYYY-MM-DD of an instant (createdAt, receivedAt, paidAt, cancelledAt). */
export function bangkokDateOf(iso: string): string {
  return new Date(Date.parse(iso) + BANGKOK_OFFSET_MS).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/** P-11: an earlier pay date is sent as noon Bangkok of that day; today sends no paidAt (the server's now). */
export function paidAtOf(date: string, today: string): { paidAt?: string } {
  return date === today ? {} : { paidAt: `${date}T12:00:00+07:00` };
}
