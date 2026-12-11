import {
  CreatePurchaseOrderSchema,
  CreateSupplierSchema,
  PurchaseOrderListQuerySchema,
  UpdatePurchaseOrderSchema,
  UpdateSupplierSchema,
} from './purchasing.js';

const SUPPLIER_ID = '11111111-1111-4111-8111-111111111111';
const ITEM_A = '22222222-2222-4222-8222-222222222222';
const ITEM_B = '33333333-3333-4333-8333-333333333333';

const VALID_SUPPLIER = {
  name: '  เจริญผล ลิคเคอร์ ',
  contactName: 'เอ็ม',
  phone: null,
  lineId: '@charoenphol-sales',
  creditDays: 30,
  note: null,
};

const VALID_PO = {
  supplierId: SUPPLIER_ID,
  note: null,
  lines: [{ inventoryItemId: ITEM_A, qtyPurchaseUnits: '2', expectedUnitCost: '8520.00' }],
};

describe('Supplier schemas', () => {
  it('trims supplier fields and accepts nullable optional fields', () => {
    const parsed = CreateSupplierSchema.parse(VALID_SUPPLIER);
    expect(parsed.name).toBe('เจริญผล ลิคเคอร์');
    expect(UpdateSupplierSchema.parse(VALID_SUPPLIER).creditDays).toBe(30);
  });

  it.each([
    ['empty trimmed name', { ...VALID_SUPPLIER, name: '   ' }],
    ['negative creditDays', { ...VALID_SUPPLIER, creditDays: -1 }],
    ['decimal creditDays', { ...VALID_SUPPLIER, creditDays: 1.5 }],
    ['creditDays over 365', { ...VALID_SUPPLIER, creditDays: 366 }],
    ['whitespace contactName', { ...VALID_SUPPLIER, contactName: '   ' }],
  ])('rejects %s', (_label, payload) => {
    expect(CreateSupplierSchema.safeParse(payload).success).toBe(false);
    expect(UpdateSupplierSchema.safeParse(payload).success).toBe(false);
  });
});

describe('PurchaseOrder schemas', () => {
  it('accepts valid create and update PO payloads', () => {
    expect(CreatePurchaseOrderSchema.parse(VALID_PO).lines).toHaveLength(1);
    expect(UpdatePurchaseOrderSchema.parse(VALID_PO).lines).toHaveLength(1);
  });

  it.each([
    ['0 lines', { ...VALID_PO, lines: [] }],
    [
      '101 lines',
      {
        ...VALID_PO,
        lines: Array.from({ length: 101 }, (_, idx) => ({
          inventoryItemId: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
          qtyPurchaseUnits: '1',
          expectedUnitCost: null,
        })),
      },
    ],
    ['zero qty', { ...VALID_PO, lines: [{ inventoryItemId: ITEM_A, qtyPurchaseUnits: '0', expectedUnitCost: null }] }],
    [
      'zero decimal qty',
      { ...VALID_PO, lines: [{ inventoryItemId: ITEM_A, qtyPurchaseUnits: '0.000', expectedUnitCost: null }] },
    ],
    [
      'more than 3 decimals',
      { ...VALID_PO, lines: [{ inventoryItemId: ITEM_A, qtyPurchaseUnits: '1.2345', expectedUnitCost: null }] },
    ],
    [
      'duplicate item',
      {
        ...VALID_PO,
        lines: [
          { inventoryItemId: ITEM_A, qtyPurchaseUnits: '1', expectedUnitCost: null },
          { inventoryItemId: ITEM_A, qtyPurchaseUnits: '2', expectedUnitCost: null },
        ],
      },
    ],
    [
      'cost without 2 decimals',
      { ...VALID_PO, lines: [{ inventoryItemId: ITEM_A, qtyPurchaseUnits: '1', expectedUnitCost: '100' }] },
    ],
    [
      'negative cost',
      { ...VALID_PO, lines: [{ inventoryItemId: ITEM_A, qtyPurchaseUnits: '1', expectedUnitCost: '-1.00' }] },
    ],
    [
      'cost over 10 integer digits',
      {
        ...VALID_PO,
        lines: [{ inventoryItemId: ITEM_B, qtyPurchaseUnits: '1', expectedUnitCost: '12345678901.00' }],
      },
    ],
  ])('rejects %s', (_label, payload) => {
    expect(CreatePurchaseOrderSchema.safeParse(payload).success).toBe(false);
    expect(UpdatePurchaseOrderSchema.safeParse(payload).success).toBe(false);
  });

  it('defaults list limit to 50 and coerces string limits', () => {
    expect(PurchaseOrderListQuerySchema.parse({}).limit).toBe(50);
    expect(PurchaseOrderListQuerySchema.parse({ limit: '2', status: 'sent', cursor: SUPPLIER_ID })).toEqual({
      limit: 2,
      status: 'sent',
      cursor: SUPPLIER_ID,
    });
    expect(PurchaseOrderListQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
  });
});
