import type { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidPoCursorError } from '../../domain/purchase-order.errors.js';
import { PurchaseOrderLineEntity } from './purchase-order-line.entity.js';
import { PurchaseOrderEntity } from './purchase-order.entity.js';
import { PurchaseOrderTypeormQuery } from './purchase-order.typeorm-query.js';

const PO_1 = '11111111-1111-4111-8111-111111111111';
const PO_2 = '22222222-2222-4222-8222-222222222222';
const PO_3 = '33333333-3333-4333-8333-333333333333';
const SUP_ID = '44444444-4444-4444-8444-444444444444';
const NOW = new Date('2026-12-11T10:00:00.000Z');

describe('PurchaseOrderTypeormQuery', () => {
  let query: PurchaseOrderTypeormQuery;
  let qb: {
    andWhere: ReturnType<typeof vi.fn>;
    orderBy: ReturnType<typeof vi.fn>;
    addOrderBy: ReturnType<typeof vi.fn>;
    take: ReturnType<typeof vi.fn>;
    getMany: ReturnType<typeof vi.fn>;
  };
  let orderRepo: {
    exists: ReturnType<typeof vi.fn>;
    createQueryBuilder: ReturnType<typeof vi.fn>;
  };
  let lineRepo: { find: ReturnType<typeof vi.fn> };
  let queryFn: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    qb = {
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      addOrderBy: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      getMany: vi.fn(),
    };
    orderRepo = {
      exists: vi.fn(),
      createQueryBuilder: vi.fn().mockReturnValue(qb),
    };
    lineRepo = { find: vi.fn() };
    queryFn = vi.fn();
    const txHost = {
      tx: {
        query: queryFn,
        getRepository: vi.fn((entity) => {
          if (entity === PurchaseOrderEntity) return orderRepo;
          if (entity === PurchaseOrderLineEntity) return lineRepo;
          throw new Error('unexpected entity');
        }),
      },
    };
    query = new PurchaseOrderTypeormQuery(
      txHost as unknown as TransactionHost<TransactionalAdapterTypeOrm>,
    );
  });

  it('throws InvalidPoCursorError when cursor does not exist', async () => {
    orderRepo.exists.mockResolvedValueOnce(false);
    await expect(query.listPage({ limit: 50, cursor: PO_1 })).rejects.toBeInstanceOf(InvalidPoCursorError);
  });

  it('slices limit + 1 rows to compute hasMore', async () => {
    const makeRow = (id: string, poNo: string) => ({
      id,
      poNo,
      supplierId: SUP_ID,
      status: 'draft',
      sentAt: null,
      note: null,
      createdAt: NOW,
      updatedAt: NOW,
    });
    qb.getMany.mockResolvedValueOnce([makeRow(PO_3, 'PO-0003'), makeRow(PO_2, 'PO-0002'), makeRow(PO_1, 'PO-0001')]);

    const page = await query.listPage({ limit: 2 });
    expect(page.hasMore).toBe(true);
    expect(page.rows.map((r) => r.id)).toEqual([PO_3, PO_2]);
  });

  it('aggregates status counts including zeros', async () => {
    queryFn.mockResolvedValueOnce([
      { status: 'draft', count: 2 },
      { status: 'sent', count: 1 },
    ]);
    expect(await query.countByStatus()).toEqual({
      all: 3,
      draft: 2,
      sent: 1,
      received: 0,
      closed_short: 0,
      cancelled: 0,
    });
  });

  it('returns [] for findLinesByPoIds([]) without querying', async () => {
    expect(await query.findLinesByPoIds([])).toEqual([]);
    expect(lineRepo.find).not.toHaveBeenCalled();
  });
});
