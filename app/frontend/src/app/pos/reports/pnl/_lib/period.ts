import type { PnlPeriod } from "@bar/contracts";
import { addDays, formatShortDate } from "@/lib/utils/business-date";
import { formatMonth, formatMonthName, isMonth, pastMonthOptions, shiftMonth } from "./months";

// BRIEF-135 P-3 · P-7 · P-8 · P-10: the วัน · เดือน · ปี period of P&L and กำไรต่อเมนู.

export interface PeriodChoice {
  period: PnlPeriod;
  /** P-3: the picked day, the 1st of the month, or 1 Jan — what is sent and kept in `?date=`. */
  date: string;
}

export interface PeriodOption {
  value: string;
  label: string;
}

export const UNITS = [
  { value: "day", label: "วัน" },
  { value: "month", label: "เดือน" },
  { value: "year", label: "ปี" },
] as const satisfies ReadonlyArray<{ value: PnlPeriod; label: string }>;

export const UNIT_WORD: Record<PnlPeriod, string> = { day: "วัน", month: "เดือน", year: "ปี" };
export const JUMP_LABEL: Record<PnlPeriod, string> = { day: "วันนี้", month: "เดือนนี้", year: "ปีนี้" };

const DAY_CHOICES = 31;
const PAST_YEARS = 2;
// The board's weekday row (Screen.dc.html pkDay); Intl's short form varies by ICU version.
const WEEKDAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."] as const;
const weekdayOf = (date: string) => WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];

/** "2026-12-10" → "พฤ. 10 ธ.ค." */
export const formatDayLabel = (date: string) => `${weekdayOf(date)} ${formatShortDate(date)}`;

/** "2026-01-01" → "2569" */
export const buddhistYear = (date: string) => String(Number(date.slice(0, 4)) + 543);

export function currentDate(period: PnlPeriod, today: string): string {
  if (period === "day") return today;
  return period === "month" ? `${today.slice(0, 7)}-01` : `${today.slice(0, 4)}-01-01`;
}

/** P-7: newest first — 31 days, this month + 12, this year + 2. */
export function periodOptions(period: PnlPeriod, today: string): PeriodOption[] {
  if (period === "day") {
    return Array.from({ length: DAY_CHOICES }, (_, index) => {
      const date = addDays(today, -index);
      return { value: date, label: index === 0 ? `${formatDayLabel(date)} (วันนี้)` : formatDayLabel(date) };
    });
  }
  if (period === "month") {
    return pastMonthOptions(today.slice(0, 7)).map(({ value, label }) => ({ value: `${value}-01`, label }));
  }
  return Array.from({ length: PAST_YEARS + 1 }, (_, index) => {
    const date = `${Number(today.slice(0, 4)) - index}-01-01`;
    return { value: date, label: index === 0 ? `${buddhistYear(date)} (ปีนี้)` : buddhistYear(date) };
  });
}

const isUnit = (value: string | null): value is PnlPeriod => UNITS.some((unit) => unit.value === value);

/** `?period&date`, else BRIEF-134's `?month`, else this month; a date outside the P-7 options is today's (P-10). */
export function choosePeriod(params: URLSearchParams, today: string): PeriodChoice {
  const unit = params.get("period");
  const month = params.get("month");
  const period = isUnit(unit) ? unit : "month";
  const asked = isUnit(unit) ? params.get("date") : month !== null && isMonth(month) ? `${month}-01` : null;
  const known = periodOptions(period, today).some((option) => option.value === asked);
  return { period, date: asked !== null && known ? asked : currentDate(period, today) };
}

/** The short badge beside the period bar (board `cmp`): what this period is compared with. */
export function compareBadge({ period, date }: PeriodChoice, today: string, time: string): string {
  const running = date === currentDate(period, today);
  if (period === "day") {
    const name = weekdayOf(date);
    return running ? `เทียบ ${name} ที่แล้ว (ถึง ${time})` : `เทียบ ${name} ที่แล้ว`;
  }
  if (period === "year") {
    const year = Number(buddhistYear(date)) - 1;
    return running ? `เทียบ ${year} ช่วงเดียวกัน` : `เทียบ ${year}`;
  }
  const previous = shiftMonth(date.slice(0, 7), -1);
  if (!running) return `เทียบ ${formatMonth(previous)}`;
  const lastDay = Number(addDays(date, -1).slice(8));
  return `เทียบ ${formatMonthName(previous)} 1–${Math.min(Number(today.slice(8)), lastDay)}`;
}

/** "แสดง 7 จาก 7 เมนูที่ขายใน<…>" (board IT.span). */
export function spanName({ period, date }: PeriodChoice, today: string, time: string): string {
  const running = date === currentDate(period, today);
  if (period === "day") return running ? `วันนี้ (ถึง ${time})` : formatDayLabel(date);
  if (period === "year") return running ? `ปี ${buddhistYear(date)} (ถึง ${formatShortDate(today)})` : `ปี ${buddhistYear(date)}`;
  return running ? `${formatMonthName(date.slice(0, 7))} (ถึงวันนี้)` : formatMonth(date.slice(0, 7));
}

/** P-8: the pages share `?period&date`; the expense pages only know the month of `date`. */
export function periodQuery({ period, date }: PeriodChoice): string {
  return `period=${period}&date=${date}`;
}
