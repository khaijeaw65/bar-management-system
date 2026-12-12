import type { StockItemSupplierService } from '../../inventory/application/stock-item-supplier.service.js';
import type { IPoItemReader } from '../domain/ports/po-item.reader.port.js';
import type { IReorderCandidate, IReorderQuery } from '../domain/ports/reorder.query.port.js';
import type { ISupplierRepository } from '../domain/ports/supplier.repository.port.js';
import { ReorderService } from './reorder.service.js';

const ITEM_ID = '11111111-1111-4111-8111-111111111111';
const SUPPLIER_ID = '22222222-2222-4222-8222-222222222222';

function makeCandidate(overrides: Partial<IReorderCandidate> = {}): IReorderCandidate {
  return {
    inventoryItemId: ITEM_ID,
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
    defaultSupplierId: SUPPLIER_ID,
    defaultSupplierName: 'เจริญผล ลิคเคอร์',
    defaultSupplierActive: true,
    request: null,
    ...overrides,
  };
}

describe('ReorderService list and setDefaultSupplier (BRIEF-113 P-2, P-3, P-5)', () => {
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

  it('validates item first, then supplier, then delegates to StockItemSupplierService', async () => {
    const order: string[] = [];
    const itemReader = {
      findByIds: vi.fn().mockImplementation(async () => {
        order.push('item');
        return [{ id: ITEM_ID, isActive: true }];
      }),
    } as unknown as IPoItemReader;
    const supplierRepo = {
      findById: vi.fn().mockImplementation(async () => {
        order.push('supplier');
        return { id: SUPPLIER_ID, isActive: true };
      }),
    } as unknown as ISupplierRepository;
    const stockSupplier = {
      setDefaultSupplier: vi.fn().mockImplementation(async () => {
        order.push('port');
      }),
    } as unknown as StockItemSupplierService;
    const service = new ReorderService({} as IReorderQuery, supplierRepo, itemReader, stockSupplier);

    const res = await service.setDefaultSupplier(ITEM_ID, SUPPLIER_ID);
    expect(res).toEqual({ inventoryItemId: ITEM_ID, defaultSupplierId: SUPPLIER_ID });
    expect(order).toEqual(['item', 'supplier', 'port']);
  });

  it('rejects inactive item before checking supplier, and rejects inactive supplier before writing', async () => {
    const supplierFind = vi.fn();
    const portWrite = vi.fn();
    const serviceBadItem = new ReorderService(
      {} as IReorderQuery,
      { findById: supplierFind } as unknown as ISupplierRepository,
      { findByIds: vi.fn().mockResolvedValue([{ id: ITEM_ID, isActive: false }]) } as unknown as IPoItemReader,
      { setDefaultSupplier: portWrite } as unknown as StockItemSupplierService,
    );
    await expect(serviceBadItem.setDefaultSupplier(ITEM_ID, SUPPLIER_ID)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'สินค้าไม่พบหรือปิดใช้งานแล้ว',
      status: 400,
    });
    expect(supplierFind).not.toHaveBeenCalled();
    expect(portWrite).not.toHaveBeenCalled();

    const serviceBadSupplier = new ReorderService(
      {} as IReorderQuery,
      { findById: vi.fn().mockResolvedValue({ id: SUPPLIER_ID, isActive: false }) } as unknown as ISupplierRepository,
      { findByIds: vi.fn().mockResolvedValue([{ id: ITEM_ID, isActive: true }]) } as unknown as IPoItemReader,
      { setDefaultSupplier: portWrite } as unknown as StockItemSupplierService,
    );
    await expect(serviceBadSupplier.setDefaultSupplier(ITEM_ID, SUPPLIER_ID)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'ผู้ขายไม่พบหรือปิดใช้งานแล้ว',
      status: 400,
    });
    expect(portWrite).not.toHaveBeenCalled();
  });
});
