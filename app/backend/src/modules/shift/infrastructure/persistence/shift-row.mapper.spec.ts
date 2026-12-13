import { rowsOf, toCheckRecord, toShiftRecord } from './shift-row.mapper.js';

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

  describe('open_tab_count (DR-065)', () => {
    const row = (openTabCount: unknown): Record<string, unknown> => ({
      id: 's-1',
      business_date: '2026-12-09',
      window_start: new Date('2026-12-09T11:00:00.000Z'),
      opened_at: new Date('2026-12-09T11:00:00.000Z'),
      opened_by_name: 'บีม',
      closed_at: new Date('2026-12-09T19:10:00.000Z'),
      closed_by_name: 'บีม',
      reviewed_at: null,
      reviewed_by_name: null,
      note: null,
      total_transfer_verified: '0.00',
      total_transfer_manual: '0.00',
      total_cash: '0.00',
      manual_count: 0,
      manual_unchecked: 0,
      open_tab_count: openTabCount,
    });

    it('reads the count, and NULL as null — never 0', () => {
      expect(toShiftRecord(row(2)).openTabCount).toBe(2);
      expect(toShiftRecord(row(0)).openTabCount).toBe(0);
      expect(toShiftRecord(row(null)).openTabCount).toBeNull();
    });

    it('throws on a value that is not a safe integer (CORE-02)', () => {
      expect(() => toShiftRecord(row('2'))).toThrow('row is missing an integer');
      expect(() => toShiftRecord(row(1.5))).toThrow('row is missing an integer');
    });
  });
});
