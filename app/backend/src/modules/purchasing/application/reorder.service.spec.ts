import { Logger } from '@nestjs/common';
import type { CreatePurchaseOrder } from '@bar/contracts';
import type { StockItemSupplierService } from '../../inventory/application/stock-item-supplier.service.js';
import type { IPoItemReader } from '../domain/ports/po-item.reader.port.js';
import type { IReorderCandidate, IReorderLineState, IReorderQuery } from '../domain/ports/reorder.query.port.js';
import type { ISupplierRepository } from '../domain/ports/supplier.repository.port.js';
import type { PurchaseOrderService } from './purchase-order.service.js';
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
    const query = {
      list: vi.fn().mockResolvedValue([
        makeCandidate(),
        makeCandidate({
          name: 'Soda',
          category: 'C',
          lowStockThreshold: null,
          request: { requestedAt, requestedByName: 'Beam', note: 'เหลือลังเดียว' },
        }),
      ]),
    } as unknown as IReorderQuery;
    const service = new ReorderService(
      query,
      {} as PurchaseOrderService,
      {} as ISupplierRepository,
      {} as IPoItemReader,
      {} as StockItemSupplierService,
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
      const query = {
        lockReorderPo: vi.fn().mockImplementation(async () => {
          events.push('lockReorderPo');
        }),
        readLineStates: vi.fn().mockImplementation(async () => {
          events.push('readLineStates');
          return states;
        }),
      } as unknown as IReorderQuery;
      let poSeq = 1;
      const poService = {
        create: vi.fn().mockImplementation(async (input: CreatePurchaseOrder) => {
          const name = input.supplierId === SUP_CHAROEN ? 'เจริญผล ลิคเคอร์' : 'ช้างทอง ดิสทริบิวชั่น';
          events.push(`create:${name}`);
          return makeOrderView(`PO-000${poSeq++}`, input, name);
        }),
      } as unknown as PurchaseOrderService;
      const service = new ReorderService(
        query,
        poService,
        {} as ISupplierRepository,
        {} as IPoItemReader,
        {} as StockItemSupplierService,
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
      const query = {
        lockReorderPo: vi.fn().mockResolvedValue(undefined),
        readLineStates: vi.fn().mockResolvedValue(states),
      } as unknown as IReorderQuery;
      const poService = {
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
      } as unknown as PurchaseOrderService;
      const service = new ReorderService(
        query,
        poService,
        {} as ISupplierRepository,
        {} as IPoItemReader,
        {} as StockItemSupplierService,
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
    const query = {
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
    } as unknown as IReorderQuery;
    const service = new ReorderService(
      query,
      { create: poCreate } as unknown as PurchaseOrderService,
      {} as ISupplierRepository,
      {} as IPoItemReader,
      {} as StockItemSupplierService,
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
    const itemReader = {
      findByIds: vi.fn().mockImplementation(async () => {
        order.push('item');
        return [{ id: ITEM_A, isActive: true }];
      }),
    } as unknown as IPoItemReader;
    const supplierRepo = {
      findById: vi.fn().mockImplementation(async () => {
        order.push('supplier');
        return { id: SUP_CHAROEN, isActive: true };
      }),
    } as unknown as ISupplierRepository;
    const stockSupplier = {
      setDefaultSupplier: vi.fn().mockImplementation(async () => {
        order.push('port');
      }),
    } as unknown as StockItemSupplierService;
    const service = new ReorderService(
      {} as IReorderQuery,
      {} as PurchaseOrderService,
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
      {} as IReorderQuery,
      {} as PurchaseOrderService,
      { findById: supplierFind } as unknown as ISupplierRepository,
      { findByIds: vi.fn().mockResolvedValue([{ id: ITEM_A, isActive: false }]) } as unknown as IPoItemReader,
      { setDefaultSupplier: portWrite } as unknown as StockItemSupplierService,
    );
    await expect(serviceBadItem.setDefaultSupplier(ITEM_A, SUP_CHAROEN)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'สินค้าไม่พบหรือปิดใช้งานแล้ว',
      status: 400,
    });
    expect(supplierFind).not.toHaveBeenCalled();
    expect(portWrite).not.toHaveBeenCalled();

    const serviceBadSupplier = new ReorderService(
      {} as IReorderQuery,
      {} as PurchaseOrderService,
      { findById: vi.fn().mockResolvedValue({ id: SUP_CHAROEN, isActive: false }) } as unknown as ISupplierRepository,
      { findByIds: vi.fn().mockResolvedValue([{ id: ITEM_A, isActive: true }]) } as unknown as IPoItemReader,
      { setDefaultSupplier: portWrite } as unknown as StockItemSupplierService,
    );
    await expect(serviceBadSupplier.setDefaultSupplier(ITEM_A, SUP_CHAROEN)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'ผู้ขายไม่พบหรือปิดใช้งานแล้ว',
      status: 400,
    });
    expect(portWrite).not.toHaveBeenCalled();
  });
});
