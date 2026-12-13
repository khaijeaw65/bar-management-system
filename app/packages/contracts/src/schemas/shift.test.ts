import { ApiErrorDataSchema } from './api-error.js';
import {
  CheckPaymentBodySchema,
  CurrentShiftSchema,
  RestockChecklistBodySchema,
  RestockChecklistResultSchema,
  ShiftAlreadyOpenDataSchema,
  ShiftDetailSchema,
  ShiftListItemSchema,
  ShiftListQuerySchema,
} from './shift.js';

const SHIFT = {
  id: '6f1f3a0e-6b1c-4a52-9a43-0c5b8d1e2f01',
  businessDate: '2026-12-09',
  windowStart: '2026-12-09T11:00:00.000Z',
  openedAt: '2026-12-09T11:00:00.000Z',
  openedByName: 'บีม',
  closedAt: null,
  closedByName: null,
  reviewedAt: null,
  reviewedByName: null,
  note: null,
  status: 'open',
};

describe('ShiftListQuerySchema', () => {
  it('accepts one day and 92 days', () => {
    expect(ShiftListQuerySchema.safeParse({ from: '2026-12-01', to: '2026-12-01' }).success).toBe(true);
    expect(ShiftListQuerySchema.safeParse({ from: '2026-10-01', to: '2026-12-31' }).success).toBe(true);
  });

  it('rejects to before from, 93 days, a missing bound and a bad date', () => {
    expect(ShiftListQuerySchema.safeParse({ from: '2026-12-02', to: '2026-12-01' }).error?.issues[0]?.path).toEqual(['to']);
    expect(ShiftListQuerySchema.safeParse({ from: '2026-09-30', to: '2026-12-31' }).error?.issues[0]?.path).toEqual(['to']);
    expect(ShiftListQuerySchema.safeParse({ from: '2026-12-01' }).success).toBe(false);
    expect(ShiftListQuerySchema.safeParse({ from: '2026-13-01', to: '2026-12-01' }).success).toBe(false);
  });
});

describe('shift note bodies', () => {
  it('trims the note, allows it to be absent, and rejects blank or over 500 characters', () => {
    expect(CheckPaymentBodySchema.parse({ note: '  ตรวจแล้ว ' })).toEqual({ note: 'ตรวจแล้ว' });
    expect(CheckPaymentBodySchema.parse({})).toEqual({});
    expect(CheckPaymentBodySchema.safeParse({ note: '   ' }).success).toBe(false);
    expect(CheckPaymentBodySchema.safeParse({ note: 'x'.repeat(501) }).success).toBe(false);
  });
});

describe('CurrentShiftSchema', () => {
  it('accepts a live shift with one hand-confirmed transfer and one open tab', () => {
    const parsed = CurrentShiftSchema.safeParse({
      shift: SHIFT,
      summary: {
        transferVerified: '1200.00',
        transferManual: '600.00',
        cash: '420.00',
        total: '2220.00',
        manualCount: 1,
        manualUnchecked: 1,
      },
      handConfirmed: [
        {
          paymentId: '6f1f3a0e-6b1c-4a52-9a43-0c5b8d1e2f02',
          tableLabel: 'T3',
          amount: '600.00',
          confirmedByName: 'ต้น',
          confirmedAt: '2026-12-09T13:00:00.000Z',
          reason: 'direct_transfer',
          note: null,
          checked: { byName: 'บีม', at: '2026-12-09T15:40:00.000Z', note: null },
        },
      ],
      openTabs: [{ visitId: '6f1f3a0e-6b1c-4a52-9a43-0c5b8d1e2f03', tableLabel: 'T1', openedAt: '2026-12-09T11:30:00.000Z' }],
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects a numeric amount and a negative count', () => {
    const summary = { transferVerified: 0, transferManual: '0.00', cash: '0.00', total: '0.00', manualCount: -1, manualUnchecked: 0 };
    expect(CurrentShiftSchema.safeParse({ shift: SHIFT, summary, handConfirmed: [], openTabs: [] }).success).toBe(false);
  });
});

describe('ShiftAlreadyOpenDataSchema', () => {
  it('is one of the API error data shapes', () => {
    const data = {
      details: { shiftId: SHIFT.id, openedByName: 'บีม', openedAt: '2026-12-09T11:00:00.000Z' },
    };
    expect(ShiftAlreadyOpenDataSchema.safeParse(data).success).toBe(true);
    expect(ApiErrorDataSchema.safeParse(data).success).toBe(true);
  });
});

describe('RestockChecklistBodySchema', () => {
  const ids = (count: number): string[] =>
    Array.from({ length: count }, (_, index) => `6f1f3a0e-6b1c-4a52-9a43-${index.toString().padStart(12, '0')}`);

  it('accepts 1 and 200 distinct uuids', () => {
    expect(RestockChecklistBodySchema.parse({ itemIds: ids(1) })).toEqual({ itemIds: ids(1) });
    expect(RestockChecklistBodySchema.safeParse({ itemIds: ids(200) }).success).toBe(true);
  });

  it('rejects an empty list, 201 ids, a duplicate, a non-uuid and a missing list with the P-1 messages', () => {
    const [first] = ids(1);
    expect(RestockChecklistBodySchema.safeParse({ itemIds: [] }).error?.issues[0]?.message).toBe('เลือกอย่างน้อย 1 รายการ');
    expect(RestockChecklistBodySchema.safeParse({ itemIds: ids(201) }).error?.issues[0]?.message).toBe(
      'เลือกได้ไม่เกิน 200 รายการ',
    );
    expect(RestockChecklistBodySchema.safeParse({ itemIds: [first, first] }).error?.issues[0]?.message).toBe('มีรายการซ้ำ');
    expect(RestockChecklistBodySchema.safeParse({ itemIds: ['not-a-uuid'] }).success).toBe(false);
    expect(RestockChecklistBodySchema.safeParse({}).success).toBe(false);
  });
});

describe('RestockChecklistResultSchema', () => {
  it('holds two id lists', () => {
    const [first] = ids();
    expect(RestockChecklistResultSchema.parse({ requested: [first], alreadyRequested: [] })).toEqual({
      requested: [first],
      alreadyRequested: [],
    });
    expect(RestockChecklistResultSchema.safeParse({ requested: ['x'], alreadyRequested: [] }).success).toBe(false);
  });

  function ids(): string[] {
    return ['6f1f3a0e-6b1c-4a52-9a43-0c5b8d1e2f01'];
  }
});

describe('openTabCount (DR-065)', () => {
  const SUMMARY = { transferVerified: '0.00', transferManual: '0.00', cash: '0.00', total: '0.00', manualCount: 0, manualUnchecked: 0 };
  const CLOSED = { ...SHIFT, closedAt: '2026-12-09T19:10:00.000Z', closedByName: 'บีม', status: 'closed' };

  it('ShiftDetail carries a top-level count: a whole number or null', () => {
    const detail = (openTabCount: unknown) => ({ shift: CLOSED, summary: SUMMARY, handConfirmed: [], openTabCount });
    expect(ShiftDetailSchema.parse(detail(2)).openTabCount).toBe(2);
    expect(ShiftDetailSchema.parse(detail(0)).openTabCount).toBe(0);
    expect(ShiftDetailSchema.parse(detail(null)).openTabCount).toBeNull();
    expect(ShiftDetailSchema.safeParse(detail(-1)).success).toBe(false);
    expect(ShiftDetailSchema.safeParse(detail(1.5)).success).toBe(false);
    expect(ShiftDetailSchema.safeParse({ shift: CLOSED, summary: SUMMARY, handConfirmed: [] }).success).toBe(false);
  });

  it('ShiftListItem carries the count flat, beside summary', () => {
    expect(ShiftListItemSchema.parse({ ...CLOSED, summary: SUMMARY, openTabCount: 2 }).openTabCount).toBe(2);
    expect(ShiftListItemSchema.parse({ ...SHIFT, summary: SUMMARY, openTabCount: null }).openTabCount).toBeNull();
    expect(ShiftListItemSchema.safeParse({ ...CLOSED, summary: SUMMARY }).success).toBe(false);
  });
});
