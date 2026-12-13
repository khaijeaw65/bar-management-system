import { describe, expect, it } from 'vitest';
import { toMonthOtherIncome } from './other-income.sql.js';

describe('other-income.sql row reader', () => {
  it('reads one month and kind', () => {
    expect(toMonthOtherIncome({ month: '2026-11', kind: 'ticket', amount: '900.00' })).toEqual({
      month: '2026-11',
      kind: 'ticket',
      amount: '900.00',
    });
  });

  it('refuses a kind it does not know', () => {
    expect(() => toMonthOtherIncome({ month: '2026-11', kind: 'deposit', amount: '1.00' })).toThrow('other-income kind');
  });
});
