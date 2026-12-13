import { Logger } from '@nestjs/common';
import type { CreatePurchaseOrder } from '@bar/contracts';
import { StockItemSupplierService } from '../../inventory/application/stock-item-supplier.service.js';
import { IPoItemReader } from '../domain/ports/po-item.reader.port.js';
import { IReorderQuery, type IReorderCandidate, type IReorderLineState } from '../domain/ports/reorder.query.port.js';
import { ISupplierRepository } from '../domain/ports/supplier.repository.port.js';
import { PurchaseOrderService } from './purchase-order.service.js';
import type { IPurchaseOrderView } from './purchase-order.types.js';
import { ReorderService } from './reorder.service.js';

vi.mock('@nestjs-cls/transactional', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nestjs-cls/transactional')>();
  return { ...actual, Transactional: () => () => undefined };
});

const ITEM_A = '11111111-1111-4111-8111-111111111111';
const ITEM_B = '22222222-2222-4222-8222-222222222222';
const ITEM_C = '33333333-3333-4333-8333-333333333333';
const ITEM_D = '44444444-4444-4444-8444-444444444444';
const SUP_CHAROEN = '55555555-5555-4555-8555-555555555555';
const SUP_CHANG = '66666666-6666-4666-8666-666666666666';

// Typed doubles built on the real prototypes (CORE-01: no `as unknown as`), as receipt.typeorm-query.spec.ts does.
function fakeOf<T extends object>(prototype: T, members: Partial<T> = {}): T {
  return Object.assign(Object.create(prototype), members);
}
const fakeQuery = (members: Partial<IReorderQuery> = {}): IReorderQuery => fakeOf(IReorderQuery.prototype, members);
const fakePoService = (members: Partial<PurchaseOrderService> = {}): PurchaseOrderService =>
  fakeOf(PurchaseOrderService.prototype, members);
const fakeSuppliers = (members: Partial<ISupplierRepository> = {}): ISupplierRepository =>
  fakeOf(ISupplierRepository.prototype, members);
const fakeItemReader = (members: Partial<IPoItemReader> = {}): IPoItemReader => fakeOf(IPoItemReader.prototype, members);
const fakeStockSupplier = (members: Partial<StockItemSupplierService> = {}): StockItemSupplierService =>
  fakeOf(StockItemSupplierService.prototype, members);

function makeCandidate(overrides: Partial<IReorderCandidate> = {}): IReorderCandidate {
  return {
    inventoryItemId: ITEM_A,
    name: 'Jim Beam',
    category: 'A',
    unit: 'ml',
    containerName: 'ขวด',
    containerSize: '700.000',
    purchaseUnit: 'ลัง',
    unitsPerPurchase: '8400.000',
    quantityOnHand: '800.000',
    lowStockThreshold: '1400.000',
    averageCost: '1.0000',
    defaultSupplierId: SUP_CHAROEN,
    defaultSupplierName: 'เจริญผล ลิคเคอร์',
    defaultSupplierActive: true,
    request: null,
    ...overrides,
  };
}

function makeOrderView(poNo: string, input: CreatePurchaseOrder, supplierName: string): IPurchaseOrderView {
  const now = new Date('2026-12-12T10:00:00.000Z');
  return {
    id: `99999999-9999-4999-8999-${poNo.slice(-4).padStart(12, '0')}`,
    poNo,
    supplierId: input.supplierId,
    supplierName,
    status: 'draft',
    sentAt: null,
    note: input.note,
    lines: input.lines.map((line, index) => ({
      id: `88888888-8888-4888-8888-${String(index + 1).padStart(12, '0')}`,
      inventoryItemId: line.inventoryItemId,
      itemName: line.inventoryItemId,
      unit: 'ml',
      containerName: null,
      containerSize: null,
      purchaseUnit: null,
      unitsPerPurchase: null,
      qtyPurchaseUnits: `${line.qtyPurchaseUnits}.000`,
      expectedUnitCost: line.expectedUnitCost,
      lineTotal: line.expectedUnitCost,
    })),
    expectedTotal: '0.00',
    createdAt: now,
    updatedAt: now,
  };
}

describe('ReorderService (BRIEF-113 P-2, P-3, P-4, P-5)', () => {
  it('computes reason and suggestedQty for threshold and request candidates', async () => {
    const requestedAt = new Date('2026-12-12T10:00:00.000Z');
    const query = fakeQuery({
      list: vi.fn().mockResolvedValue([
        makeCandidate(),
        makeCandidate({
          name: 'Soda',
          category: 'C',
          lowStockThreshold: null,
          request: { requestedAt, requestedByName: 'Beam', note: 'เหลือลังเดียว' },
        }),
      ]),
    });
    const service = new ReorderService(
      query,
      fakePoService(),
      fakeSuppliers(),
      fakeItemReader(),
      fakeStockSupplier(),
    );

    const result = await service.list();
    expect(result.items[0]).toMatchObject({ reason: 'threshold', suggestedQty: '1.000', request: null });
    expect(result.items[1]).toMatchObject({
      reason: 'request',
      suggestedQty: '1.000',
      request: { requestedAt, requestedByName: 'Beam', note: 'เหลือลังเดียว' },
    });
  });

  it('acquires advisory lock first, groups by supplier name, preserves line order, and logs only after commit', async () => {
    const events: string[] = [];
    const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation((msg: unknown) => {
      events.push(`log:${String(msg).split(' ')[0]}`);
    });
    try {
      const states: IReorderLineState[] = [
        {
          inventoryItemId: ITEM_A,
          isActive: true,
          defaultSupplierId: SUP_CHANG,
          defaultSupplierName: 'ช้างทอง ดิสทริบิวชั่น',
          defaultSupplierActive: true,
          hasOpenPo: false,
        },
        {
          inventoryItemId: ITEM_B,
          isActive: true,
          defaultSupplierId: SUP_CHAROEN,
          defaultSupplierName: 'เจริญผล ลิคเคอร์',
          defaultSupplierActive: true,
          hasOpenPo: false,
        },
        {
          inventoryItemId: ITEM_C,
          isActive: true,
          defaultSupplierId: null,
          defaultSupplierName: null,
          defaultSupplierActive: false,
          hasOpenPo: false,
        },
        {
          inventoryItemId: ITEM_D,
          isActive: true,
          defaultSupplierId: SUP_CHAROEN,
          defaultSupplierName: 'เจริญผล ลิคเคอร์',
          defaultSupplierActive: true,
          hasOpenPo: true,
        },
      ];
      const query = fakeQuery({
        lockReorderPo: vi.fn().mockImplementation(async () => {
          events.push('lockReorderPo');
        }),
        readLineStates: vi.fn().mockImplementation(async () => {
          events.push('readLineStates');
          return states;
        }),
      });
      let poSeq = 1;
      const poService = fakePoService({
        create: vi.fn().mockImplementation(async (input: CreatePurchaseOrder) => {
          const name = input.supplierId === SUP_CHAROEN ? 'เจริญผล ลิคเคอร์' : 'ช้างทอง ดิสทริบิวชั่น';
          events.push(`create:${name}`);
          return makeOrderView(`PO-000${poSeq++}`, input, name);
        }),
      });
      const service = new ReorderService(
        query,
        poService,
        fakeSuppliers(),
        fakeItemReader(),
        fakeStockSupplier(),
      );

      const res = await service.createPos({
        lines: [
          { inventoryItemId: ITEM_A, qtyPurchaseUnits: '2', expectedUnitCost: null },
          { inventoryItemId: ITEM_B, qtyPurchaseUnits: '1', expectedUnitCost: '8400.00' },
          { inventoryItemId: ITEM_C, qtyPurchaseUnits: '1', expectedUnitCost: null },
          { inventoryItemId: ITEM_D, qtyPurchaseUnits: '1', expectedUnitCost: null },
        ],
      });

      expect(events).toEqual([
        'lockReorderPo',
        'readLineStates',
        'create:เจริญผล ลิคเคอร์',
        'create:ช้างทอง ดิสทริบิวชั่น',
        'log:reorder.po_created',
        'log:reorder.po_created',
      ]);
      expect(res.orders.map((po) => po.supplierName)).toEqual(['เจริญผล ลิคเคอร์', 'ช้างทอง ดิสทริบิวชั่น']);
      expect(res.unassigned).toEqual([ITEM_C]);
      expect(res.alreadyOrdered).toEqual([ITEM_D]);
    } finally {
      logSpy.mockRestore();
    }
  });

  it('propagates errors from the second supplier group without logging so the outer transaction rolls back', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    try {
      const states: IReorderLineState[] = [
        {
          inventoryItemId: ITEM_A,
          isActive: true,
          defaultSupplierId: SUP_CHAROEN,
          defaultSupplierName: 'เจริญผล ลิคเคอร์',
          defaultSupplierActive: true,
          hasOpenPo: false,
        },
        {
          inventoryItemId: ITEM_B,
          isActive: true,
          defaultSupplierId: SUP_CHANG,
          defaultSupplierName: 'ช้างทอง ดิสทริบิวชั่น',
          defaultSupplierActive: true,
          hasOpenPo: false,
        },
      ];
      const query = fakeQuery({
        lockReorderPo: vi.fn().mockResolvedValue(undefined),
        readLineStates: vi.fn().mockResolvedValue(states),
      });
      const poService = fakePoService({
        create: vi
          .fn()
          .mockResolvedValueOnce(
            makeOrderView(
              'PO-0001',
              { supplierId: SUP_CHAROEN, note: null, lines: [{ inventoryItemId: ITEM_A, qtyPurchaseUnits: '1', expectedUnitCost: null }] },
              'เจริญผล ลิคเคอร์',
            ),
          )
          .mockRejectedValueOnce(new Error('second group failed')),
      });
      const service = new ReorderService(
        query,
        poService,
        fakeSuppliers(),
        fakeItemReader(),
        fakeStockSupplier(),
      );

      await expect(
        service.createPos({
          lines: [
            { inventoryItemId: ITEM_A, qtyPurchaseUnits: '1', expectedUnitCost: null },
            { inventoryItemId: ITEM_B, qtyPurchaseUnits: '1', expectedUnitCost: null },
          ],
        }),
      ).rejects.toThrow('second group failed');
      expect(logSpy).not.toHaveBeenCalled();
    } finally {
      logSpy.mockRestore();
    }
  });

  it('rejects an inactive item in createPos before creating any PO', async () => {
    const poCreate = vi.fn();
    const query = fakeQuery({
      lockReorderPo: vi.fn().mockResolvedValue(undefined),
      readLineStates: vi.fn().mockResolvedValue([
        {
          inventoryItemId: ITEM_A,
          isActive: false,
          defaultSupplierId: SUP_CHAROEN,
          defaultSupplierName: 'เจริญผล ลิคเคอร์',
          defaultSupplierActive: true,
          hasOpenPo: false,
        },
      ]),
    });
    const service = new ReorderService(
      query,
      fakePoService({ create: poCreate }),
      fakeSuppliers(),
      fakeItemReader(),
      fakeStockSupplier(),
    );

    await expect(
      service.createPos({
        lines: [{ inventoryItemId: ITEM_A, qtyPurchaseUnits: '1', expectedUnitCost: null }],
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'สินค้าไม่พบหรือปิดใช้งานแล้ว',
      status: 400,
    });
    expect(poCreate).not.toHaveBeenCalled();
  });

  it('validates item first, then supplier, then delegates to StockItemSupplierService', async () => {
    const order: string[] = [];
    const itemReader = fakeItemReader({
      findByIds: vi.fn().mockImplementation(async () => {
        order.push('item');
        return [{ id: ITEM_A, isActive: true }];
      }),
    });
    const supplierRepo = fakeSuppliers({
      findById: vi.fn().mockImplementation(async () => {
        order.push('supplier');
        return { id: SUP_CHAROEN, isActive: true };
      }),
    });
    const stockSupplier = fakeStockSupplier({
      setDefaultSupplier: vi.fn().mockImplementation(async () => {
        order.push('port');
      }),
    });
    const service = new ReorderService(
      fakeQuery(),
      fakePoService(),
      supplierRepo,
      itemReader,
      stockSupplier,
    );

    const res = await service.setDefaultSupplier(ITEM_A, SUP_CHAROEN);
    expect(res).toEqual({ inventoryItemId: ITEM_A, defaultSupplierId: SUP_CHAROEN });
    expect(order).toEqual(['item', 'supplier', 'port']);
  });

  it('rejects inactive item before checking supplier, and rejects inactive supplier before writing', async () => {
    const supplierFind = vi.fn();
    const portWrite = vi.fn();
    const serviceBadItem = new ReorderService(
      fakeQuery(),
      fakePoService(),
      fakeSuppliers({ findById: supplierFind }),
      fakeItemReader({ findByIds: vi.fn().mockResolvedValue([{ id: ITEM_A, isActive: false }]) }),
      fakeStockSupplier({ setDefaultSupplier: portWrite }),
    );
    await expect(serviceBadItem.setDefaultSupplier(ITEM_A, SUP_CHAROEN)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'สินค้าไม่พบหรือปิดใช้งานแล้ว',
      status: 400,
    });
    expect(supplierFind).not.toHaveBeenCalled();
    expect(portWrite).not.toHaveBeenCalled();

    const serviceBadSupplier = new ReorderService(
      fakeQuery(),
      fakePoService(),
      fakeSuppliers({ findById: vi.fn().mockResolvedValue({ id: SUP_CHAROEN, isActive: false }) }),
      fakeItemReader({ findByIds: vi.fn().mockResolvedValue([{ id: ITEM_A, isActive: true }]) }),
      fakeStockSupplier({ setDefaultSupplier: portWrite }),
    );
    await expect(serviceBadSupplier.setDefaultSupplier(ITEM_A, SUP_CHAROEN)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'ผู้ขายไม่พบหรือปิดใช้งานแล้ว',
      status: 400,
    });
    expect(portWrite).not.toHaveBeenCalled();
  });
});
