import { DomainException } from '../../../common/domain-exception.js';
import { IStockItemRepository } from '../domain/ports/stock-item.repository.port.js';
import type { IStockItem } from '../domain/stock-item.types.js';
import { StockItemSupplierService } from './stock-item-supplier.service.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => () => undefined,
}));

const ITEM_ID = '11111111-1111-4111-8111-111111111111';
const SUPPLIER_ID = '22222222-2222-4222-8222-222222222222';

function makeItem(isActive: boolean): IStockItem {
  const now = new Date('2026-12-12T00:00:00.000Z');
  return {
    id: ITEM_ID,
    name: 'Jim Beam',
    category: 'A',
    unit: 'ml',
    containerName: 'ขวด',
    containerSize: '700.000',
    quantityOnHand: '800.000',
    lowStockThreshold: '1400.000',
    auto86Enabled: true,
    purchaseUnit: 'ลัง',
    unitsPerPurchase: '8400.000',
    averageCost: '1.0000',
    isActive,
    status: 'low',
    createdAt: now,
    updatedAt: now,
  };
}

class FakeStockRepo extends IStockItemRepository {
  public readonly events: string[] = [];
  public saved = new Map<string, string>();
  public item: IStockItem | null = makeItem(true);

  public insert = vi.fn();
  public insertOpeningTransaction = vi.fn();
  public update = vi.fn();
  public archive = vi.fn();
  public isUsedInRecipe = vi.fn();
  public list = vi.fn();
  public sinceOpenFor = vi.fn();

  public async lockById(id: string): Promise<IStockItem | null> {
    this.events.push(`lock:${id}`);
    return this.item?.id === id ? this.item : null;
  }

  public async saveDefaultSupplier(id: string, supplierId: string): Promise<void> {
    this.events.push(`save:${id}:${supplierId}`);
    this.saved.set(id, supplierId);
  }
}

describe('StockItemSupplierService (BRIEF-113 P-6)', () => {
  it('locks the item row before saving defaultSupplierId', async () => {
    const repo = new FakeStockRepo();
    const service = new StockItemSupplierService(repo);

    await service.setDefaultSupplier(ITEM_ID, SUPPLIER_ID);

    expect(repo.events).toEqual([`lock:${ITEM_ID}`, `save:${ITEM_ID}:${SUPPLIER_ID}`]);
    expect(repo.saved.get(ITEM_ID)).toBe(SUPPLIER_ID);
  });

  it('rejects an archived item without writing', async () => {
    const repo = new FakeStockRepo();
    repo.item = makeItem(false);
    const service = new StockItemSupplierService(repo);

    await expect(service.setDefaultSupplier(ITEM_ID, SUPPLIER_ID)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'สินค้าไม่พบหรือปิดใช้งานแล้ว',
      status: 400,
    });
    expect(repo.saved.size).toBe(0);
  });

  it('rejects an unknown item without writing', async () => {
    const repo = new FakeStockRepo();
    repo.item = null;
    const service = new StockItemSupplierService(repo);

    await expect(service.setDefaultSupplier(ITEM_ID, SUPPLIER_ID)).rejects.toBeInstanceOf(DomainException);
    expect(repo.saved.size).toBe(0);
  });
});
