import { countsInMonth, monthBounds, monthOf, recurringStatus } from './finance-month.js';

describe('finance-month', () => {
  it('gives the first and last day of a month, leap February and December included', () => {
    expect(monthBounds('2026-11')).toEqual({ first: '2026-11-01', last: '2026-11-30' });
    expect(monthBounds('2028-02')).toEqual({ first: '2028-02-01', last: '2028-02-29' });
    expect(monthBounds('2026-12')).toEqual({ first: '2026-12-01', last: '2026-12-31' });
    expect(monthOf('2026-12-12')).toBe('2026-12');
  });

  it('counts a template in a month it overlaps, and not before it starts or after it ends', () => {
    const november = monthBounds('2026-11');
    expect(countsInMonth({ activeFrom: '2026-01-01', activeUntil: null }, november)).toBe(true);
    expect(countsInMonth({ activeFrom: '2026-12-01', activeUntil: null }, november)).toBe(false);
    expect(countsInMonth({ activeFrom: '2026-01-01', activeUntil: '2026-10-31' }, november)).toBe(false);
    expect(countsInMonth({ activeFrom: '2026-01-01', activeUntil: '2026-11-01' }, november)).toBe(true);
    expect(countsInMonth({ activeFrom: '2026-11-30', activeUntil: null }, november)).toBe(true);
  });

  it('never counts an upcoming template ended before it began', () => {
    expect(countsInMonth({ activeFrom: '2027-01-01', activeUntil: '2026-12-31' }, monthBounds('2026-12'))).toBe(false);
    expect(countsInMonth({ activeFrom: '2027-01-01', activeUntil: '2026-12-31' }, monthBounds('2027-01'))).toBe(false);
  });

  it('marks a template ended, upcoming or active', () => {
    expect(recurringStatus({ activeFrom: '2026-01-01', activeUntil: '2026-12-31' }, '2026-12-12')).toBe('ended');
    expect(recurringStatus({ activeFrom: '2027-01-01', activeUntil: null }, '2026-12-12')).toBe('upcoming');
    expect(recurringStatus({ activeFrom: '2026-12-01', activeUntil: null }, '2026-12-12')).toBe('active');
    expect(recurringStatus({ activeFrom: '2026-12-12', activeUntil: null }, '2026-12-12')).toBe('active');
  });
});
