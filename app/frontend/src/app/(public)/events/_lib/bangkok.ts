// Bangkok calendar dates and clocks for the public page. Asia/Bangkok has no DST, so a fixed +07:00 shift is exact.
const OFFSET_MS = 7 * 3600_000;
const DAY_MS = 86_400_000;

export const MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** Sunday first, as `Date.getUTCDay()`. */
export const WEEKDAYS_SHORT = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
export const WEEKDAYS_FULL = ["วันอาทิตย์", "วันจันทร์", "วันอังคาร", "วันพุธ", "วันพฤหัสบดี", "วันศุกร์", "วันเสาร์"];

/** `list[index]`, wrapping a weekday or month index into range; a list that is too short is a bug, so it throws. */
export function pick<T>(list: readonly T[], index: number): T {
  const item = list[((index % list.length) + list.length) % list.length];
  if (item === undefined) throw new RangeError(`no item ${index} in a list of ${list.length}`);
  return item;
}

export interface BangkokMoment {
  /** YYYY-MM-DD */
  date: string;
  /** 0 = Sunday */
  weekday: number;
  /** HH:MM */
  clock: string;
}

export function bangkokMoment(instant: Date | string): BangkokMoment {
  const wall = new Date(new Date(instant).getTime() + OFFSET_MS);
  const iso = wall.toISOString();
  return { date: iso.slice(0, 10), weekday: wall.getUTCDay(), clock: iso.slice(11, 16) };
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** "2026-12-12" → "ส. 12 ธ.ค." */
export function dayLabel(date: string): string {
  return `${pick(WEEKDAYS_SHORT, weekdayOf(date))} ${Number(date.slice(8, 10))} ${pick(MONTHS_SHORT, Number(date.slice(5, 7)) - 1)}`;
}

/** "2026-12" → "ธ.ค. 2569" (Buddhist year). */
export function monthLabel(month: string): string {
  return `${pick(MONTHS_SHORT, Number(month.slice(5, 7)) - 1)} ${Number(month.slice(0, 4)) + 543}`;
}

/** "2026-12" + 6 → "2027-06". */
export function addMonths(month: string, months: number): string {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + months;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export function lastDayOfMonth(month: string): string {
  return addDays(`${addMonths(month, 1)}-01`, -1);
}
