// P-2: month labels "พ.ย. 2569" (Thai short month, Buddhist year); formatShortDate covers only "8 พ.ย.".
const SHORT_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."] as const;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
/** PG1: the current month + the 12 before it. */
const PAST_MONTHS = 12;
/** P-5: the add-recurring first month — this month + the next 2. */
const FIRST_MONTH_CHOICES = 3;

export interface MonthOption {
  value: string;
  label: string;
}

export const isMonth = (value: string) => MONTH_RE.test(value);

/** "2026-11" → "พ.ย. 2569" */
export function formatMonth(month: string): string {
  return `${SHORT_MONTHS[Number(month.slice(5, 7)) - 1]} ${Number(month.slice(0, 4)) + 543}`;
}

/** "2026-12" + 1 → "2027-01" */
export function shiftMonth(month: string, delta: number): string {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

const option = (month: string, current: string): MonthOption => ({
  value: month,
  label: month === current ? `${formatMonth(month)} (เดือนนี้)` : formatMonth(month),
});

/** Newest first: this month, then the 12 before it. */
export function pastMonthOptions(current: string): MonthOption[] {
  return Array.from({ length: PAST_MONTHS + 1 }, (_, index) => option(shiftMonth(current, -index), current));
}

export function firstMonthOptions(current: string): MonthOption[] {
  return Array.from({ length: FIRST_MONTH_CHOICES }, (_, index) => option(shiftMonth(current, index), current));
}

/** "2026-11-30" → "30 พ.ย. 2569" (the board's dialog date, AD.date). */
export function formatThaiDate(date: string): string {
  return `${Number(date.slice(8, 10))} ${formatMonth(date.slice(0, 7))}`;
}

/** "2026-11" → "พ.ย." (the categories count header, board "พ.ย. (31)"). */
export const formatMonthName = (month: string) => SHORT_MONTHS[Number(month.slice(5, 7)) - 1];

/** "ส.ค.–พ.ย. 2569" in one year, "ธ.ค. 2568–พ.ย. 2569" across years, "พ.ย. 2569" for one month. */
export function formatMonthRange(from: string, to: string): string {
  if (from === to) return formatMonth(to);
  return from.slice(0, 4) === to.slice(0, 4) ? `${formatMonthName(from)}–${formatMonth(to)}` : `${formatMonth(from)}–${formatMonth(to)}`;
}
