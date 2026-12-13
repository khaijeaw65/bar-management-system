import type { Shift } from "@bar/contracts";
import { formatInstantClock, formatShortDate } from "@/lib/utils/business-date";

const MINUTE_MS = 60_000;

/** P-8: the shift's name is its open time, "18:00" (PS1 — no day / night label). */
export function shiftClock(shift: Pick<Shift, "openedAt">): string {
  return formatInstantClock(shift.openedAt);
}

/** PS1, PG2: "กะ 18:00 · 9 ธ.ค." — the business date, even when the shift runs past midnight. */
export function shiftLabel(shift: Pick<Shift, "openedAt" | "businessDate">): string {
  return `กะ ${shiftClock(shift)} · ${formatShortDate(shift.businessDate)}`;
}

/** "8 ชม. 4 นาที" from an ISO instant to now (whole minutes, never negative). */
export function elapsedSince(fromIso: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(fromIso)) / MINUTE_MS));
  return `${Math.floor(minutes / 60)} ชม. ${minutes % 60} นาที`;
}

/** "2026-12-09" → "9 ธ.ค. 2569" (Buddhist year, as the open dialog's วันทำการ line). */
export function buddhistDate(date: string): string {
  return `${formatShortDate(date)} ${Number(date.slice(0, 4)) + 543}`;
}
