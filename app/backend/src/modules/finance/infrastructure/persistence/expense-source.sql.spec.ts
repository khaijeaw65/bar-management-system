import { describe, expect, it } from 'vitest';
import { toSourcedRow } from './expense-source.sql.js';

const CREATED = new Date('2026-11-12T05:00:00.000Z');

const RECEIPT_ROW = {
  source: 'receipt',
  source_ref: 'l-1',
  category_id: 'c-1',
  category_name: 'วัตถุดิบไม่นับสต็อก',
  category_deleted: false,
  amount: '120.00',
  incurred_on: '2026-11-12',
  label: 'น้ำแข็ง',
  created_at: CREATED,
  line_no: 2,
};

describe('expense-source.sql row reader', () => {
  it('reads a receipt line with its line order', () => {
    expect(toSourcedRow(RECEIPT_ROW)).toEqual({
      source: 'receipt',
      sourceRef: 'l-1',
      categoryId: 'c-1',
      categoryName: 'วัตถุดิบไม่นับสต็อก',
      categoryDeleted: false,
      amount: '120.00',
      incurredOn: '2026-11-12',
      label: 'น้ำแข็ง',
      createdAt: CREATED,
      lineNo: 2,
    });
  });

  it('reads a payroll row without a note', () => {
    expect(toSourcedRow({ ...RECEIPT_ROW, source: 'payroll', label: null, line_no: 0 })).toMatchObject({
      source: 'payroll',
      label: null,
      lineNo: 0,
    });
  });

  it('refuses a source it does not know and a missing line order', () => {
    expect(() => toSourcedRow({ ...RECEIPT_ROW, source: 'manual' })).toThrow('unknown expense source');
    expect(() => toSourcedRow({ ...RECEIPT_ROW, line_no: null })).toThrow('integer');
  });
});
