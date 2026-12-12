import { ErrorCodeSchema } from './errors.js';
import {
  CreatePurchaseOrderSchema,
  CreateReceiptSchema,
  CreateReorderPosSchema,
  CreateSupplierSchema,
  DefaultSupplierResultSchema,
  MarkReceiptPaidSchema,
  PurchaseOrderLineSchema,
  PurchaseOrderListQuerySchema,
  ReceiptListQuerySchema,
  ReceiptListSchema,
  ReceiptPaymentMethodSchema,
  ReceiptSchema,
  ReorderItemSchema,
  ReorderListSchema,
  ReorderPosResultSchema,
  SetDefaultSupplierSchema,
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

  it('PO line carries containerSize (BRIEF-110 P-3): a 3-dp quantity or null', () => {
    const line = {
      id: SUPPLIER_ID,
      inventoryItemId: ITEM_A,
      itemName: 'Gin',
      unit: 'ml',
      containerName: 'ขวด',
      containerSize: '700.000',
      purchaseUnit: 'ลัง',
      unitsPerPurchase: '8400.000',
      qtyPurchaseUnits: '1.000',
      expectedUnitCost: '8400.00',
      lineTotal: '8400.00',
    };
    expect(PurchaseOrderLineSchema.parse(line).containerSize).toBe('700.000');
    expect(PurchaseOrderLineSchema.parse({ ...line, containerName: null, containerSize: null }).containerSize).toBeNull();
    expect(PurchaseOrderLineSchema.safeParse({ ...line, containerSize: '700' }).success).toBe(false);
    const withoutSize = Object.fromEntries(Object.entries(line).filter(([key]) => key !== 'containerSize'));
    expect(PurchaseOrderLineSchema.safeParse(withoutSize).success).toBe(false);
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

const CLIENT_KEY = '44444444-4444-4444-8444-444444444444';
const PO_ID = '55555555-5555-4555-8555-555555555555';

const VALID_PO_RECEIPT = {
  clientKey: CLIENT_KEY,
  source: 'po' as const,
  poId: PO_ID,
  supplierId: null,
  lines: [{ inventoryItemId: ITEM_A, description: null, qtyPurchaseUnits: '2', lineTotal: '17040.00' }],
  paymentMethod: 'transfer' as const,
  paid: false,
  dueDate: '2026-12-31',
  photoKey: null,
};

const VALID_CASH_RECEIPT = {
  clientKey: CLIENT_KEY,
  source: 'cash_buy' as const,
  poId: null,
  supplierId: SUPPLIER_ID,
  lines: [
    { inventoryItemId: ITEM_A, description: null, qtyPurchaseUnits: '1', lineTotal: '0.00' },
    { inventoryItemId: null, description: '  น้ำแข็ง 2 ถุง ', qtyPurchaseUnits: null, lineTotal: '40.00' },
    { inventoryItemId: null, description: 'ถุงขยะ', qtyPurchaseUnits: null, lineTotal: '25.00' },
  ],
  paymentMethod: 'cash' as const,
  paid: true,
  dueDate: null,
  photoKey: 'tmp/00000000-0000-4000-8000-000000000001.jpg',
};

describe('Receipt schemas (BRIEF-098 P-6, P-10, DR-050)', () => {
  it('accepts valid PO and cash_buy receipts including zero lineTotal and multiple expense lines', () => {
    expect(ReceiptPaymentMethodSchema.options).toEqual(['transfer', 'cash']);
    expect(CreateReceiptSchema.parse(VALID_PO_RECEIPT).source).toBe('po');
    const parsedCash = CreateReceiptSchema.parse(VALID_CASH_RECEIPT);
    expect(parsedCash.lines[1]?.description).toBe('น้ำแข็ง 2 ถุง');
  });

  it('validates ReceiptSchema response shape', () => {
    const parsed = ReceiptSchema.parse({
      id: CLIENT_KEY,
      source: 'po',
      po: { id: PO_ID, poNo: 'PO-0001', status: 'received' },
      supplierId: SUPPLIER_ID,
      supplierName: 'เจริญผล',
      receivedAt: '2026-12-11T14:00:00.000Z',
      total: '17040.00',
      paymentMethod: 'transfer',
      paid: false,
      dueDate: '2026-12-31',
      paidAt: null,
      cancelledAt: null,
      photoUrl: null,
      lines: [
        {
          id: ITEM_A,
          inventoryItemId: ITEM_A,
          description: 'Jim Beam',
          qtyPurchaseUnits: '2.000',
          qtyBaseUnits: '16800.000',
          lineTotal: '17040.00',
          unitCostBase: '1.0143',
          isExpense: false,
          overOrdered: false,
        },
      ],
      createdAt: '2026-12-11T14:00:00.000Z',
    });
    expect(parsed.total).toBe('17040.00');
  });

  it.each([
    ['rule 1: empty lines', { ...VALID_CASH_RECEIPT, lines: [] }],
    [
      'rule 1: 101 lines',
      {
        ...VALID_CASH_RECEIPT,
        lines: Array.from({ length: 101 }, (_, idx) => ({
          inventoryItemId: null,
          description: `Item ${idx + 1}`,
          qtyPurchaseUnits: null,
          lineTotal: '1.00',
        })),
      },
    ],
    [
      'rule 2: neither item nor description',
      {
        ...VALID_CASH_RECEIPT,
        lines: [{ inventoryItemId: null, description: null, qtyPurchaseUnits: null, lineTotal: '10.00' }],
      },
    ],
    [
      'rule 2: both item and description',
      {
        ...VALID_CASH_RECEIPT,
        lines: [{ inventoryItemId: ITEM_A, description: 'Lime', qtyPurchaseUnits: '1', lineTotal: '10.00' }],
      },
    ],
    [
      'rule 3: item without qty',
      {
        ...VALID_CASH_RECEIPT,
        lines: [{ inventoryItemId: ITEM_A, description: null, qtyPurchaseUnits: null, lineTotal: '10.00' }],
      },
    ],
    [
      'rule 3: expense with qty',
      {
        ...VALID_CASH_RECEIPT,
        lines: [{ inventoryItemId: null, description: 'Ice', qtyPurchaseUnits: '1', lineTotal: '10.00' }],
      },
    ],
    [
      'rule 3: zero qty',
      {
        ...VALID_CASH_RECEIPT,
        lines: [{ inventoryItemId: ITEM_A, description: null, qtyPurchaseUnits: '0', lineTotal: '10.00' }],
      },
    ],
    [
      'rule 3: >3 decimals qty',
      {
        ...VALID_CASH_RECEIPT,
        lines: [{ inventoryItemId: ITEM_A, description: null, qtyPurchaseUnits: '1.2345', lineTotal: '10.00' }],
      },
    ],
    [
      'rule 4: lineTotal without 2 decimals',
      {
        ...VALID_CASH_RECEIPT,
        lines: [{ inventoryItemId: ITEM_A, description: null, qtyPurchaseUnits: '1', lineTotal: '10' }],
      },
    ],
    [
      'rule 4: negative lineTotal',
      {
        ...VALID_CASH_RECEIPT,
        lines: [{ inventoryItemId: ITEM_A, description: null, qtyPurchaseUnits: '1', lineTotal: '-1.00' }],
      },
    ],
    [
      'rule 4: lineTotal > 10 integer digits',
      {
        ...VALID_CASH_RECEIPT,
        lines: [{ inventoryItemId: ITEM_A, description: null, qtyPurchaseUnits: '1', lineTotal: '12345678901.00' }],
      },
    ],
    [
      'rule 5: duplicate item',
      {
        ...VALID_CASH_RECEIPT,
        lines: [
          { inventoryItemId: ITEM_A, description: null, qtyPurchaseUnits: '1', lineTotal: '10.00' },
          { inventoryItemId: ITEM_A, description: null, qtyPurchaseUnits: '2', lineTotal: '20.00' },
        ],
      },
    ],
    ['rule 7: po with poId null', { ...VALID_PO_RECEIPT, poId: null }],
    ['rule 7: po with supplierId set', { ...VALID_PO_RECEIPT, supplierId: SUPPLIER_ID }],
    ['rule 7: cash_buy with poId set', { ...VALID_CASH_RECEIPT, poId: PO_ID }],
    ['rule 10: unpaid without dueDate', { ...VALID_PO_RECEIPT, paid: false, dueDate: null }],
    ['rule 10: paid with dueDate', { ...VALID_CASH_RECEIPT, paid: true, dueDate: '2026-12-31' }],
  ])('rejects %s', (_label, payload) => {
    expect(CreateReceiptSchema.safeParse(payload).success).toBe(false);
  });
});

describe('Receipt admin schemas (BRIEF-104 P-6, P-7, P-11)', () => {
  it('validates ReceiptListQuerySchema defaults, filters, and rejects invalid ranges/limits', () => {
    expect(ReceiptListQuerySchema.parse({})).toEqual({ limit: 50 });
    expect(
      ReceiptListQuerySchema.parse({
        paid: 'false',
        from: '2026-12-01',
        to: '2026-12-31',
        cursor: CLIENT_KEY,
        limit: '2',
      }),
    ).toEqual({
      paid: 'false',
      from: '2026-12-01',
      to: '2026-12-31',
      cursor: CLIENT_KEY,
      limit: 2,
    });

    expect(ReceiptListQuerySchema.safeParse({ from: '2026-12-10', to: '2026-12-09' }).success).toBe(false);
    expect(ReceiptListQuerySchema.safeParse({ from: '2026-13-01' }).success).toBe(false);
    expect(ReceiptListQuerySchema.safeParse({ limit: '0' }).success).toBe(false);
    expect(ReceiptListQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
    expect(ReceiptListQuerySchema.safeParse({ paid: 'yes' }).success).toBe(false);
  });

  it('validates ReceiptListSchema, MarkReceiptPaidSchema, and RECEIPT_CANCEL_BLOCKED error code', () => {
    const list = ReceiptListSchema.parse({
      items: [],
      nextCursor: null,
      counts: { all: 0, unpaid: 0, overdue: 0 },
    });
    expect(list.counts.all).toBe(0);
    expect(MarkReceiptPaidSchema.parse({})).toEqual({});
    expect(MarkReceiptPaidSchema.parse({ paidAt: '2026-12-01T10:00:00.000Z' }).paidAt).toBe(
      '2026-12-01T10:00:00.000Z',
    );
    expect(MarkReceiptPaidSchema.safeParse({ paidAt: '2026-12-01' }).success).toBe(false);
    expect(ErrorCodeSchema.parse('RECEIPT_CANCEL_BLOCKED')).toBe('RECEIPT_CANCEL_BLOCKED');
  });
});

describe('Reorder schemas (BRIEF-113 P-1)', () => {
  it('validates ReorderItemSchema (including negative quantityOnHand) and ReorderListSchema', () => {
    const item = ReorderItemSchema.parse({
      inventoryItemId: ITEM_A,
      name: 'Jim Beam',
      category: 'A',
      unit: 'ml',
      containerName: 'ขวด',
      containerSize: '700.000',
      purchaseUnit: 'ลัง',
      unitsPerPurchase: '8400.000',
      quantityOnHand: '-120.000',
      lowStockThreshold: '1400.000',
      averageCost: '1.0000',
      defaultSupplierId: SUPPLIER_ID,
      reason: 'request',
      request: {
        requestedAt: '2026-12-12T10:00:00.000Z',
        requestedByName: 'ต้น',
        note: 'เหลือขวดเดียว',
      },
      suggestedQty: '1.000',
    });
    expect(item.quantityOnHand).toBe('-120.000');
    expect(ReorderListSchema.parse({ items: [item] }).items).toHaveLength(1);
    expect(ReorderItemSchema.safeParse({ ...item, suggestedQty: '-1.000' }).success).toBe(false);
  });

  it('validates CreateReorderPosSchema, ReorderPosResultSchema, and default supplier schemas', () => {
    const body = CreateReorderPosSchema.parse({
      lines: [{ inventoryItemId: ITEM_A, qtyPurchaseUnits: '1', expectedUnitCost: '8400.00' }],
    });
    expect(body.lines).toHaveLength(1);

    expect(CreateReorderPosSchema.safeParse({ lines: [] }).success).toBe(false);
    expect(
      CreateReorderPosSchema.safeParse({
        lines: [
          { inventoryItemId: ITEM_A, qtyPurchaseUnits: '1', expectedUnitCost: null },
          { inventoryItemId: ITEM_A, qtyPurchaseUnits: '2', expectedUnitCost: null },
        ],
      }).success,
    ).toBe(false);

    expect(
      ReorderPosResultSchema.parse({
        orders: [],
        unassigned: [ITEM_A],
        alreadyOrdered: [ITEM_B],
      }),
    ).toEqual({
      orders: [],
      unassigned: [ITEM_A],
      alreadyOrdered: [ITEM_B],
    });

    expect(SetDefaultSupplierSchema.parse({ supplierId: SUPPLIER_ID })).toEqual({ supplierId: SUPPLIER_ID });
    expect(SetDefaultSupplierSchema.safeParse({ supplierId: 'not-a-uuid' }).success).toBe(false);
    expect(
      DefaultSupplierResultSchema.parse({ inventoryItemId: ITEM_A, defaultSupplierId: SUPPLIER_ID }),
    ).toEqual({ inventoryItemId: ITEM_A, defaultSupplierId: SUPPLIER_ID });
  });
});
