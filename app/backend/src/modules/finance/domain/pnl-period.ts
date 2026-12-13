import type { PnlQuery } from '@bar/contracts';
import { addDays } from '../../../common/business-date.js';
import { monthBounds, monthOf } from './finance-month.js';
import type { IPnlSpan } from './pnl.types.js';

/** The day, calendar month or calendar year holding `date` (P-1). */
export function periodSpan({ period, date }: PnlQuery): IPnlSpan {
  if (period === 'day') return { from: date, to: date };
  if (period === 'year') return { from: `${date.slice(0, 4)}-01-01`, to: `${date.slice(0, 4)}-12-31` };
  const bounds = monthBounds(monthOf(date));
  return { from: bounds.first, to: bounds.last };
}

export function isPartial(span: IPnlSpan, today: string): boolean {
  return span.from <= today && today <= span.to;
}

/**
 * The same span of the period before (PS8): the same weekday a week earlier, last month, or last year. While the
 * period is still running, only as far as today's day of the month (or month and day) reaches.
 */
export function previousSpan(query: PnlQuery, today: string): IPnlSpan {
  const current = periodSpan(query);
  if (query.period === 'day') return { from: addDays(current.from, -7), to: addDays(current.from, -7) };
  // The day before this period starts lies inside the one before it.
  const earlier = periodSpan({ period: query.period, date: addDays(current.from, -1) });
  if (!isPartial(current, today)) return earlier;
  if (query.period === 'year') return { from: earlier.from, to: sameDayOfYear(earlier.from, today) };
  const day = today.slice(8) < earlier.to.slice(8) ? today.slice(8) : earlier.to.slice(8);
  return { from: earlier.from, to: `${earlier.from.slice(0, 8)}${day}` };
}

/** The part of the span up to and including today; null when the span has not started (BRIEF-149 P-7). */
export function spanUntil(span: IPnlSpan, today: string): IPnlSpan | null {
  const to = span.to < today ? span.to : today;
  return span.from <= to ? { from: span.from, to } : null;
}

/** Every `YYYY-MM` the span touches, in order. */
export function monthsOf(span: IPnlSpan): string[] {
  const months: string[] = [];
  for (let month = monthOf(span.from); month <= monthOf(span.to); month = nextMonth(month)) months.push(month);
  return months;
}

// 29 February has no counterpart a year earlier: stop at the 28th.
function sameDayOfYear(yearStart: string, today: string): string {
  const monthDay = today.slice(5) === '02-29' ? '02-28' : today.slice(5);
  return `${yearStart.slice(0, 4)}-${monthDay}`;
}

function nextMonth(month: string): string {
  return addDays(monthBounds(month).last, 1).slice(0, 7);
}
