import { describe, expect, it } from 'vitest';
import { isPartial, monthsOf, periodSpan, previousSpan, spanUntil } from './pnl-period.js';

const TODAY = '2026-12-13';

describe('periodSpan', () => {
  it('is the day, the calendar month or the calendar year of the date', () => {
    expect(periodSpan({ period: 'day', date: '2026-11-30' })).toEqual({ from: '2026-11-30', to: '2026-11-30' });
    expect(periodSpan({ period: 'month', date: '2028-02-10' })).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(periodSpan({ period: 'year', date: '2026-06-01' })).toEqual({ from: '2026-01-01', to: '2026-12-31' });
  });

  it('is partial only while today is inside it', () => {
    expect(isPartial({ from: '2026-12-01', to: '2026-12-31' }, TODAY)).toBe(true);
    expect(isPartial({ from: '2026-11-01', to: '2026-11-30' }, TODAY)).toBe(false);
    expect(isPartial({ from: '2027-01-01', to: '2027-01-31' }, TODAY)).toBe(false);
  });
});

describe('previousSpan', () => {
  it('compares a day with the same weekday a week earlier', () => {
    expect(previousSpan({ period: 'day', date: '2026-01-03' }, TODAY)).toEqual({ from: '2025-12-27', to: '2025-12-27' });
  });

  it('compares a finished month or year with the whole one before', () => {
    expect(previousSpan({ period: 'month', date: '2026-01-15' }, TODAY)).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(previousSpan({ period: 'year', date: '2025-06-01' }, TODAY)).toEqual({ from: '2024-01-01', to: '2024-12-31' });
  });

  it('stops at today’s day of the month, or the month’s last day when it is shorter', () => {
    expect(previousSpan({ period: 'month', date: TODAY }, TODAY)).toEqual({ from: '2026-11-01', to: '2026-11-13' });
    expect(previousSpan({ period: 'month', date: '2026-03-01' }, '2026-03-31')).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
  });

  it('stops a running year at the same month and day, the 28th for 29 February', () => {
    expect(previousSpan({ period: 'year', date: TODAY }, TODAY)).toEqual({ from: '2025-01-01', to: '2025-12-13' });
    expect(previousSpan({ period: 'year', date: '2028-02-29' }, '2028-02-29')).toEqual({
      from: '2027-01-01',
      to: '2027-02-28',
    });
  });
});

describe('monthsOf', () => {
  it('lists every month the span touches, across a year end', () => {
    expect(monthsOf({ from: '2026-11-13', to: '2027-01-02' })).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(monthsOf({ from: '2026-05-05', to: '2026-05-05' })).toEqual(['2026-05']);
    expect(monthsOf({ from: '2026-01-01', to: '2026-12-31' })).toHaveLength(12);
  });
});

describe('spanUntil', () => {
  it('stops a running span at today, keeps a past one, and drops one that has not started', () => {
    expect(spanUntil({ from: '2026-12-01', to: '2026-12-31' }, TODAY)).toEqual({ from: '2026-12-01', to: TODAY });
    expect(spanUntil({ from: '2026-11-01', to: '2026-11-30' }, TODAY)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(spanUntil({ from: TODAY, to: TODAY }, TODAY)).toEqual({ from: TODAY, to: TODAY });
    expect(spanUntil({ from: '2026-12-14', to: '2026-12-14' }, TODAY)).toBeNull();
  });
});
