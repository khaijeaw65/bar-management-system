import { addMonths, lastDayOfMonth, monthLabel, weekdayOf } from "./bangkok";

// P-8: the whole-bar month grid. Whole months, as the server (booking-horizon.ts): every day from today to the
// last day of the horizon month is open unless a confirmed whole bar took it.

export type CalendarCell =
  | { kind: "blank"; key: string }
  | { kind: "day"; key: string; date: string; day: number; label: string; taken: boolean; past: boolean };

export interface CalendarMonth {
  month: string;
  title: string;
  cells: CalendarCell[];
  canPrev: boolean;
  canNext: boolean;
  hint: string;
}

export interface CalendarInput {
  /** YYYY-MM shown */
  month: string;
  /** YYYY-MM-DD (Bangkok) */
  today: string;
  closedDates: readonly string[];
  horizonMonths: number;
}

export function horizonMonth(today: string, horizonMonths: number): string {
  return addMonths(today.slice(0, 7), horizonMonths);
}

export function calendarMonth({ month, today, closedDates, horizonMonths }: CalendarInput): CalendarMonth {
  const last = horizonMonth(today, horizonMonths);
  return {
    month,
    title: monthLabel(month),
    cells: [...blanks(month), ...days(month, today, new Set(closedDates))],
    canPrev: month > today.slice(0, 7),
    canNext: month < last,
    hint:
      month === last
        ? `เดือนสุดท้ายที่รับจอง (ล่วงหน้า ${horizonMonths} เดือน)`
        : `เลือกได้ถึง ${monthLabel(last)} (ล่วงหน้า ${horizonMonths} เดือน) · วันที่ขีดฆ่า = มีงานเหมาร้านแล้ว`,
  };
}

/** Sunday-first grid: blanks before the 1st. */
function blanks(month: string): CalendarCell[] {
  return Array.from({ length: weekdayOf(`${month}-01`) }, (_, index) => ({ kind: "blank", key: `blank-${index}` }));
}

function days(month: string, today: string, closed: ReadonlySet<string>): CalendarCell[] {
  const count = Number(lastDayOfMonth(month).slice(8, 10));
  const title = monthLabel(month);
  return Array.from({ length: count }, (_, index) => {
    const day = index + 1;
    const date = `${month}-${String(day).padStart(2, "0")}`;
    return { kind: "day", key: date, date, day, label: `${day} ${title}`, taken: closed.has(date), past: date < today };
  });
}
