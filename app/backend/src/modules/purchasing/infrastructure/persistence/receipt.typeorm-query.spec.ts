import { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { EntityManager } from 'typeorm';
import { vi } from 'vitest';
import { InvalidReceiptCursorError } from '../../domain/receipt.errors.js';
import type { IReceiptHeaderRow } from './receipt.sql.js';
import { ReceiptTypeormQuery } from './receipt.typeorm-query.js';
import { StockReceiptLineEntity } from './stock-receipt-line.entity.js';
import { StockReceiptEntity } from './stock-receipt.entity.js';

const R1 = '11111111-1111-4111-8111-111111111111';
const R2 = '22222222-2222-4222-8222-222222222222';
const R3 = '33333333-3333-4333-8333-333333333333';

function makeHeaderRow(id: string): IReceiptHeaderRow {
  return {
    id,
    clientKey: id,
    source: 'cash_buy',
    poId: null,
    poNo: null,
    poStatus: null,
    supplierId: null,
    supplierName: null,
    receivedAt: '2026-12-11T14:00:00.000Z',
    total: '100.00',
    paymentMethod: 'cash',
    paid: true,
    dueDate: null,
    paidAt: '2026-12-11T14:00:00.000Z',
    cancelledAt: null,
    photoKey: null,
    createdAt: '2026-12-11T14:00:00.000Z',
  };
}

function makeQueryHarness() {
  const receiptRepo = { exists: vi.fn<() => Promise<boolean>>() };
  const lineRepo = { find: vi.fn<() => Promise<StockReceiptLineEntity[]>>() };
  const queryFn = vi.fn();

  const manager: EntityManager = Object.assign(Object.create(EntityManager.prototype), {
    query: queryFn,
    getRepository: (entity: unknown) => {
      if (entity === StockReceiptEntity) return receiptRepo;
      if (entity === StockReceiptLineEntity) return lineRepo;
      throw new Error('unexpected entity');
    },
  });
  const txHost: TransactionHost<TransactionalAdapterTypeOrm> = Object.create(TransactionHost.prototype);
  Object.defineProperty(txHost, 'tx', { value: manager });

  return { query: new ReceiptTypeormQuery(txHost), receiptRepo, lineRepo, queryFn };
}

describe('ReceiptTypeormQuery', () => {
  it('throws InvalidReceiptCursorError when cursor does not exist', async () => {
    const { query, receiptRepo } = makeQueryHarness();
    receiptRepo.exists.mockResolvedValueOnce(false);
    await expect(query.listPage({ limit: 50, cursor: R1 })).rejects.toBeInstanceOf(InvalidReceiptCursorError);
  });

  it('slices limit + 1 headers to set hasMore without dropping ties', async () => {
    const { query, queryFn } = makeQueryHarness();
    queryFn.mockResolvedValueOnce([makeHeaderRow(R3), makeHeaderRow(R2), makeHeaderRow(R1)]);

    const page = await query.listPage({ limit: 2 });
    expect(page.hasMore).toBe(true);
    expect(page.headers.map((h) => h.id)).toEqual([R3, R2]);
  });

  it('short-circuits findLinesByReceiptIds([]) and queries In([...]) otherwise', async () => {
    const { query, lineRepo } = makeQueryHarness();
    expect(await query.findLinesByReceiptIds([])).toEqual([]);
    expect(lineRepo.find).not.toHaveBeenCalled();

    const lineRow = Object.assign(new StockReceiptLineEntity(), {
      id: '44444444-4444-4444-8444-444444444444',
      receiptId: R1,
      lineNo: 1,
      inventoryItemId: null,
      description: 'น้ำแข็ง',
      qtyPurchaseUnits: null,
      qtyBaseUnits: null,
      lineTotal: '40.00',
      unitCostBase: null,
      isExpense: true,
      overOrdered: false,
    });
    lineRepo.find.mockResolvedValueOnce([lineRow]);
    const lines = await query.findLinesByReceiptIds([R1]);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.description).toBe('น้ำแข็ง');
  });

  it('returns parsed integer counts for all, unpaid, and overdue', async () => {
    const { query, queryFn } = makeQueryHarness();
    queryFn.mockResolvedValueOnce([{ all: 5, unpaid: 2, overdue: 1 }]);
    expect(await query.counts()).toEqual({ all: 5, unpaid: 2, overdue: 1 });
  });
});
