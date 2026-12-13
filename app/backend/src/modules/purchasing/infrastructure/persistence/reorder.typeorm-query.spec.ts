import { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { EntityManager } from 'typeorm';
import {
  LOCK_REORDER_ITEMS_SQL,
  LOCK_REORDER_PO_SQL,
  LOCK_REORDER_SUPPLIERS_SQL,
  OPEN_PO_EXISTS_SQL,
  REORDER_LIST_SQL,
} from './reorder.sql.js';
import { ReorderTypeormQuery } from './reorder.typeorm-query.js';

const ITEM_A = '11111111-1111-4111-8111-111111111111';
const ITEM_B = '22222222-2222-4222-8222-222222222222';
const SUPPLIER_1 = '33333333-3333-4333-8333-333333333333';

function makeHost(queryFn: ReturnType<typeof vi.fn>): TransactionHost<TransactionalAdapterTypeOrm> {
  const manager: EntityManager = Object.assign(Object.create(EntityManager.prototype), { query: queryFn });
  const txHost: TransactionHost<TransactionalAdapterTypeOrm> = Object.create(TransactionHost.prototype);
  Object.defineProperty(txHost, 'tx', { value: manager });
  return txHost;
}

describe('ReorderTypeormQuery & SQL contracts (BRIEF-113 P-2, P-4)', () => {
  it('uses shared open-PO fragment, LATERAL newest request, and id-ordered FOR KEY SHARE locks', () => {
    expect(REORDER_LIST_SQL).toContain(OPEN_PO_EXISTS_SQL);
    expect(REORDER_LIST_SQL).toContain('LEFT JOIN LATERAL');
    expect(REORDER_LIST_SQL).toContain('ORDER BY r.created_at DESC, r.id DESC');
    expect(REORDER_LIST_SQL).toContain('LIMIT 1');

    expect(LOCK_REORDER_PO_SQL).toContain("pg_advisory_xact_lock(hashtextextended('purchasing:reorder-po', 0))");
    expect(LOCK_REORDER_ITEMS_SQL).toContain(OPEN_PO_EXISTS_SQL);
    expect(LOCK_REORDER_ITEMS_SQL).toMatch(/ORDER BY i\.id ASC\s+FOR KEY SHARE OF i/);
    expect(LOCK_REORDER_SUPPLIERS_SQL).toMatch(/ORDER BY s\.id ASC\s+FOR KEY SHARE/);
  });

  it('maps list() rows including Date conversion for requestedAt', async () => {
    const queryFn = vi.fn().mockResolvedValue([
      {
        inventoryItemId: ITEM_A,
        name: 'Soda',
        category: 'C',
        unit: 'piece',
        containerName: null,
        containerSize: null,
        purchaseUnit: null,
        unitsPerPurchase: null,
        quantityOnHand: '0.000',
        lowStockThreshold: null,
        averageCost: null,
        defaultSupplierId: null,
        defaultSupplierName: null,
        defaultSupplierActive: false,
        requestedAt: '2026-12-12T10:00:00.000Z',
        requestedByName: 'Beam',
        requestNote: 'เหลือลังเดียว',
      },
    ]);
    const repo = new ReorderTypeormQuery(makeHost(queryFn));

    const items = await repo.list();
    expect(items).toHaveLength(1);
    expect(items[0]?.request).toEqual({
      requestedAt: new Date('2026-12-12T10:00:00.000Z'),
      requestedByName: 'Beam',
      note: 'เหลือลังเดียว',
    });
  });

  it('locks items then referenced suppliers in readLineStates()', async () => {
    const queryFn = vi
      .fn()
      .mockResolvedValueOnce([
        { inventoryItemId: ITEM_A, isActive: true, defaultSupplierId: SUPPLIER_1, hasOpenPo: false },
        { inventoryItemId: ITEM_B, isActive: true, defaultSupplierId: null, hasOpenPo: true },
      ])
      .mockResolvedValueOnce([{ id: SUPPLIER_1, name: 'เจริญผล ลิคเคอร์', isActive: true }]);
    const repo = new ReorderTypeormQuery(makeHost(queryFn));

    const states = await repo.readLineStates([ITEM_A, ITEM_B]);
    expect(queryFn.mock.calls[0]?.[0]).toBe(LOCK_REORDER_ITEMS_SQL);
    expect(queryFn.mock.calls[1]?.[0]).toBe(LOCK_REORDER_SUPPLIERS_SQL);
    expect(queryFn.mock.calls[1]?.[1]).toEqual([[SUPPLIER_1]]);
    expect(states).toEqual([
      {
        inventoryItemId: ITEM_A,
        isActive: true,
        defaultSupplierId: SUPPLIER_1,
        defaultSupplierName: 'เจริญผล ลิคเคอร์',
        defaultSupplierActive: true,
        hasOpenPo: false,
      },
      {
        inventoryItemId: ITEM_B,
        isActive: true,
        defaultSupplierId: null,
        defaultSupplierName: null,
        defaultSupplierActive: false,
        hasOpenPo: true,
      },
    ]);
  });
});
