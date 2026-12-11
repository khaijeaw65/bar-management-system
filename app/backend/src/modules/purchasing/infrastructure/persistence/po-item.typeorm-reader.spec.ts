import type { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PO_ITEM_BY_IDS_SQL } from './po-item.sql.js';
import { PoItemTypeormReader } from './po-item.typeorm-reader.js';

const ITEM_ID = '11111111-1111-4111-8111-111111111111';

describe('PoItemTypeormReader', () => {
  let reader: PoItemTypeormReader;
  let queryFn: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    queryFn = vi.fn();
    const txHost = { tx: { query: queryFn } };
    reader = new PoItemTypeormReader(
      txHost as unknown as TransactionHost<TransactionalAdapterTypeOrm>,
    );
  });

  it('returns [] without querying when ids is empty', async () => {
    expect(await reader.findByIds([])).toEqual([]);
    expect(queryFn).not.toHaveBeenCalled();
  });

  it('reads inventory_item rows with PO_ITEM_BY_IDS_SQL and maps snake_case columns', async () => {
    queryFn.mockResolvedValueOnce([
      {
        id: ITEM_ID,
        name: 'Jim Beam',
        unit: 'ml',
        container_name: 'ขวด',
        container_size: '700.000',
        purchase_unit: 'ลัง',
        units_per_purchase: '12.000',
        category: 'A',
        is_active: true,
      },
    ]);

    const items = await reader.findByIds([ITEM_ID]);
    expect(queryFn).toHaveBeenCalledWith(PO_ITEM_BY_IDS_SQL, [[ITEM_ID]]);
    expect(items).toEqual([
      {
        id: ITEM_ID,
        name: 'Jim Beam',
        unit: 'ml',
        containerName: 'ขวด',
        containerSize: '700.000',
        purchaseUnit: 'ลัง',
        unitsPerPurchase: '12.000',
        category: 'A',
        isActive: true,
      },
    ]);
  });
});
