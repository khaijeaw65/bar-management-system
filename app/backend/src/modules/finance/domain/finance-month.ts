import type { RecurringExpenseStatus } from '@bar/contracts';
import type { IMonthBounds, ITemplateSpan } from './finance.types.js';

const DAY_MS = 24 * 3600 * 1000;

/** `YYYY-MM` → its first and last calendar day. */
export function monthBounds(month: string): IMonthBounds {
  const first = `${month}-01`;
  const firstOfNext = Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1);
  return { first, last: new Date(firstOfNext - DAY_MS).toISOString().slice(0, 10) };
}

/** `YYYY-MM-DD` → `YYYY-MM`. */
export function monthOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

/** A template counts in a month when it started by the month's last day and had not ended before its first. */
export function countsInMonth(template: ITemplateSpan, bounds: IMonthBounds): boolean {
  if (template.activeFrom > bounds.last) return false;
  return template.activeUntil === null || template.activeUntil >= bounds.first;
}

/** `ended` once an end is set · `upcoming` before its first day · otherwise `active`. */
export function recurringStatus(template: ITemplateSpan, today: string): RecurringExpenseStatus {
  if (template.activeUntil !== null) return 'ended';
  if (template.activeFrom > today) return 'upcoming';
  return 'active';
}
