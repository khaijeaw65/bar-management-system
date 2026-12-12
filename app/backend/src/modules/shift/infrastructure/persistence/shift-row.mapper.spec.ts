import { rowsOf, toCheckRecord } from './shift-row.mapper.js';

describe('shift row mapper', () => {
  it('returns the rows of an array result', () => {
    const rows = [{ id: 'k-1' }];
    expect(rowsOf(rows)).toBe(rows);
  });

  it('throws on a result that is not an array instead of reading it as no rows (CORE-02)', () => {
    expect(() => rowsOf(undefined)).toThrow();
    expect(() => rowsOf({ rows: [] })).toThrow();
  });

  it('throws when a required column is missing', () => {
    expect(() => toCheckRecord({ id: 'k-1', payment_id: 'p-1', checked_at: new Date(), note: null })).toThrow();
  });
});
