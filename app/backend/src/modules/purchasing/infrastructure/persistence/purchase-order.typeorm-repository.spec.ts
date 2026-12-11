import type { TransactionHost } from '@nestjs-cls/transactional';
import type { TransactionalAdapterTypeOrm } from '@nestjs-cls/transactional-adapter-typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PurchaseOrderLineEntity } from './purchase-order-line.entity.js';
import { PurchaseOrderEntity } from './purchase-order.entity.js';
import { PurchaseOrderTypeormRepository } from './purchase-order.typeorm-repository.js';

const PO_ID = '11111111-1111-4111-8111-111111111111';
const SUPPLIER_ID = '22222222-2222-4222-8222-222222222222';
const ITEM_A = '33333333-3333-4333-8333-333333333333';
const ITEM_B = '44444444-4444-4444-8444-444444444444';
const NOW = new Date('2026-12-11T10:00:00.000Z');

describe('PurchaseOrderTypeormRepository', () => {
  let repository: PurchaseOrderTypeormRepository;
  let orderRepo: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
    findOneOrFail: ReturnType<typeof vi.fn>;
  };
  let lineRepo: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    find: ReturnType<typeof vi.fn>;
  };
  let queryFn: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    orderRepo = {
      create: vi.fn((val) => ({ id: PO_ID, createdAt: NOW, updatedAt: NOW, ...val })),
      save: vi.fn(async (val) => val),
      findOne: vi.fn(),
      findOneOrFail: vi.fn(),
    };
    lineRepo = {
      create: vi.fn((val) => ({ id: `line-${val.lineNo}`, ...val })),
      save: vi.fn(async (val) => val),
      delete: vi.fn(async () => ({ affected: 1 })),
      find: vi.fn(),
    };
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
    repository = new PurchaseOrderTypeormRepository(
      txHost as unknown as TransactionHost<TransactionalAdapterTypeOrm>,
    );
  });

  it('formats sequence values from purchase_order_no_seq', async () => {
    queryFn.mockResolvedValueOnce([{ n: '1' }]).mockResolvedValueOnce([{ n: '10000' }]);
    expect(await repository.nextPoNumber()).toBe('PO-0001');
    expect(await repository.nextPoNumber()).toBe('PO-10000');
  });

  it('inserts PO and numbers lines 1..n in request order', async () => {
    const order = { id: PO_ID, poNo: 'PO-0001', supplierId: SUPPLIER_ID, status: 'draft', sentAt: null, note: null, createdAt: NOW, updatedAt: NOW };
    const lines = [
      { id: 'l1', poId: PO_ID, lineNo: 1, inventoryItemId: ITEM_B, qtyPurchaseUnits: '2.000', expectedUnitCost: null },
      { id: 'l2', poId: PO_ID, lineNo: 2, inventoryItemId: ITEM_A, qtyPurchaseUnits: '1.000', expectedUnitCost: '8520.00' },
    ];
    orderRepo.findOneOrFail.mockResolvedValueOnce(order);
    lineRepo.find.mockResolvedValueOnce(lines);

    const saved = await repository.insert('PO-0001', {
      supplierId: SUPPLIER_ID,
      note: null,
      lines: [
        { inventoryItemId: ITEM_B, qtyPurchaseUnits: '2', expectedUnitCost: null },
        { inventoryItemId: ITEM_A, qtyPurchaseUnits: '1', expectedUnitCost: '8520.00' },
      ],
    });

    expect(lineRepo.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ poId: PO_ID, lineNo: 1, inventoryItemId: ITEM_B }),
    );
    expect(lineRepo.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ poId: PO_ID, lineNo: 2, inventoryItemId: ITEM_A }),
    );
    expect(saved.lines.map((l) => l.lineNo)).toEqual([1, 2]);
  });

  it('locks the purchase_order row without relations', async () => {
    orderRepo.findOne.mockResolvedValueOnce(null);
    expect(await repository.lockById(PO_ID)).toBeNull();
    expect(orderRepo.findOne).toHaveBeenCalledWith({
      where: { id: PO_ID },
      lock: { mode: 'pessimistic_write' },
    });
  });

  it('replaces lines in order on replaceAndSave and updates status on saveStatus', async () => {
    const existing = { id: PO_ID, poNo: 'PO-0001', supplierId: SUPPLIER_ID, status: 'draft', sentAt: null, note: null, createdAt: NOW, updatedAt: NOW };
    const replacedLines = [{ id: 'l1', poId: PO_ID, lineNo: 1, inventoryItemId: ITEM_A, qtyPurchaseUnits: '5.000', expectedUnitCost: null }];
    orderRepo.findOneOrFail.mockResolvedValueOnce(existing).mockResolvedValueOnce({ ...existing, note: 'urgent' });
    lineRepo.find.mockResolvedValueOnce(replacedLines);

    const updated = await repository.replaceAndSave(PO_ID, {
      supplierId: SUPPLIER_ID,
      note: 'urgent',
      lines: [{ inventoryItemId: ITEM_A, qtyPurchaseUnits: '5', expectedUnitCost: null }],
    });
    expect(lineRepo.delete).toHaveBeenCalledWith({ poId: PO_ID });
    expect(updated.order.note).toBe('urgent');
    expect(updated.lines).toHaveLength(1);

    const sentAt = new Date('2026-12-11T12:00:00.000Z');
    orderRepo.findOneOrFail
      .mockResolvedValueOnce({ ...existing })
      .mockResolvedValueOnce({ ...existing, status: 'sent', sentAt });
    const sent = await repository.saveStatus(PO_ID, 'sent', sentAt);
    expect(sent.status).toBe('sent');
    expect(sent.sentAt).toEqual(sentAt);
  });
});
