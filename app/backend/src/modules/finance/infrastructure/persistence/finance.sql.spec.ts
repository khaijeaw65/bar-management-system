import { toManualRow, toRecurring } from './finance.sql.js';

const CREATED = new Date('2026-11-30T05:00:00.000Z');

describe('finance.sql row readers', () => {
  it('reads a manual row with its category state', () => {
    expect(
      toManualRow({
        id: 'e-1',
        category_id: 'c-1',
        category_name: 'ค่าซ่อม',
        category_deleted: true,
        amount: '1500.00',
        incurred_on: '2026-11-10',
        note: null,
        created_at: CREATED,
      }),
    ).toEqual({
      id: 'e-1',
      categoryId: 'c-1',
      categoryName: 'ค่าซ่อม',
      categoryDeleted: true,
      amount: '1500.00',
      incurredOn: '2026-11-10',
      note: null,
      createdAt: CREATED,
    });
  });

  it('reads a template with an open end', () => {
    expect(
      toRecurring({
        id: 'r-1',
        category_id: 'c-1',
        category_name: 'ค่าเช่า',
        category_deleted: false,
        name: 'ค่าเช่าร้าน',
        amount: '25000.00',
        active_from: '2026-01-01',
        active_until: null,
        created_at: CREATED,
      }),
    ).toMatchObject({ activeFrom: '2026-01-01', activeUntil: null, categoryDeleted: false });
  });

  it('refuses a row without the category flag', () => {
    expect(() =>
      toManualRow({
        id: 'e-1',
        category_id: 'c-1',
        category_name: 'ค่าซ่อม',
        amount: '1.00',
        incurred_on: '2026-11-10',
        note: null,
        created_at: CREATED,
      }),
    ).toThrow('row is missing a boolean');
  });
});
