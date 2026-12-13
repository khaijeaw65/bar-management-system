import { Logger } from '@nestjs/common';
import type { PurchaseOrderStatus } from '@bar/contracts';
import { vi } from 'vitest';
import { FakeStorage, asStorage } from '../../../../test/fake-storage.js';
import { StockAvailabilityService } from '../../inventory/application/stock-availability.service.js';
import { StockDeductionService } from '../../inventory/application/stock-deduction.service.js';
import { StockReceiveService } from '../../inventory/application/stock-receive.service.js';
import type { IRestockRequestRepository } from '../../inventory/domain/ports/restock-request.repository.port.js';
import type { IStockAvailabilityRepository } from '../../inventory/domain/ports/stock-availability.repository.port.js';
import type { IStockLedgerRepository } from '../../inventory/domain/ports/stock-ledger.repository.port.js';
import type { StockChange } from '../../inventory/domain/stock-ledger.types.js';
import type { IPurchaseOrderRepository } from '../domain/ports/purchase-order.repository.port.js';
import type { IReceiptQuery } from '../domain/ports/receipt.query.port.js';
import type { IReceiptRepository } from '../domain/ports/receipt.repository.port.js';
import { InvalidReceiptCursorError } from '../domain/receipt.errors.js';
import type { IReceiptLineRecord, IReceiptView } from '../domain/receipt.types.js';
import { ReceiptAdminService } from './receipt-admin.service.js';
import { ReceiptCanceller } from './receipt-canceller.service.js';
import { ReceiptPhotoService } from './receipt-photo.service.js';

vi.mock('@nestjs-cls/transactional', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nestjs-cls/transactional')>();
  return {
    ...actual,
    Transactional: () => (_target: unknown, _key: unknown, descriptor: PropertyDescriptor) => descriptor,
  };
});

const R1 = '11111111-1111-4111-8111-111111111111';
const R2 = '22222222-2222-4222-8222-222222222222';
const ACTOR_ID = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-11T14:00:00.000Z');

function makeView(id: string, overrides: Partial<IReceiptView> = {}): IReceiptView {
  return {
    id,
    clientKey: id,
    source: 'cash_buy',
    po: null,
    supplierId: null,
    supplierName: null,
    receivedAt: NOW,
    total: '100.00',
    paymentMethod: 'transfer',
    paid: false,
    dueDate: '2026-12-31',
    paidAt: null,
    cancelledAt: null,
    photoKey: null,
    lines: [],
    createdAt: NOW,
    ...overrides,
  };
}

function buildAdminHarness(options: { failNotify?: boolean; throwCursor?: boolean; emptyHasMore?: boolean } = {}) {
  const storage = new FakeStorage();
  const receipts = new Map<string, IReceiptView>([
    [R1, makeView(R1, { photoKey: `receipts/${R1}/p.jpg` })],
    [R2, makeView(R2)],
  ]);
  const linesById: IReceiptLineRecord[] = [
    {
      id: 'l-1',
      receiptId: R1,
      lineNo: 1,
      inventoryItemId: null,
      description: 'Ice',
      qtyPurchaseUnits: null,
      qtyBaseUnits: null,
      lineTotal: '100.00',
      unitCostBase: null,
      isExpense: true,
      overOrdered: false,
    },
  ];
  const notified: StockChange[] = [];

  const receiptRepo: IReceiptRepository = {
    findByClientKey: async () => null,
    insert: async () => undefined,
    findById: async (id) => receipts.get(id) ?? null,
    lockById: async (id) => {
      const r = receipts.get(id);
      if (!r) return null;
      return { id: r.id, poId: r.po?.id ?? null, paid: r.paid, paidAt: r.paidAt, cancelledAt: r.cancelledAt };
    },
    savePaid: async (id, paidAt) => {
      const r = receipts.get(id);
      if (r) receipts.set(id, { ...r, paid: true, paidAt });
    },
    saveCancelled: async (id, cancelledAt) => {
      const r = receipts.get(id);
      if (r) receipts.set(id, { ...r, cancelledAt });
    },
    hasLaterActiveFor: async () => false,
  };

  const receiptQuery: IReceiptQuery = {
    listPage: async () => {
      if (options.throwCursor) throw new InvalidReceiptCursorError();
      if (options.emptyHasMore) return { headers: [], hasMore: true };
      const r1 = receipts.get(R1);
      return { headers: r1 ? [{ ...r1, lines: [] }] : [], hasMore: true };
    },
    findLinesByReceiptIds: async (ids) => linesById.filter((l) => ids.includes(l.receiptId)),
    counts: async () => ({ all: 2, unpaid: 2, overdue: 0 }),
  };

  const poRepo: IPurchaseOrderRepository = {
    nextPoNumber: async () => 'PO-0001',
    insert: async () => {
      throw new Error('unused');
    },
    lockById: async () => null,
    findLines: async () => [],
    replaceAndSave: async () => {
      throw new Error('unused');
    },
    saveStatus: async (_id: string, _status: PurchaseOrderStatus) => {
      throw new Error('unused');
    },
  };

  const ledgerRepo: IStockLedgerRepository = {
    recipeUsesFor: async () => [],
    lockItems: async () => [],
    saveOnHand: async () => undefined,
    saveAverageCost: async () => undefined,
    insertEntries: async () => undefined,
    findOpenLoss: async () => null,
    findManualAdjustment: async () => null,
    usageRowsFor: async () => [],
    answeredLineIds: async () => new Set(),
    purchaseRowsFor: async () => [],
  };

  const availabilityRepo: IStockAvailabilityRepository = {
    findBlockedIngredients: async () => [],
    findVariantIdsUsing: async () => [],
    findOpenOverridesForPairs: async () => [],
    findUnclearedOverridesForItems: async () => [],
    insertOverrides: async () => undefined,
    clearOpenOverrides: async () => undefined,
    resolveOpenOverrides: async () => undefined,
    reopenOverridesResolvedBy: async () => undefined,
    findOpenOverridesOfItems: async () => [],
    settleOverridesAtCount: async () => undefined,
  };
  const restockRepo: IRestockRequestRepository = {
    fulfilOpenFor: async () => undefined,
    lockActiveItems: async () => [],
    findOpenItemIds: async () => [],
    insertPending: async () => undefined,
  };
  const stockReceive = new StockReceiveService(
    new StockDeductionService(ledgerRepo, availabilityRepo),
    ledgerRepo,
    restockRepo,
  );
  const canceller = new ReceiptCanceller(receiptRepo, poRepo, stockReceive);
  const photoService = new ReceiptPhotoService(asStorage(storage), { now: () => NOW });
  const stockAvailability = new StockAvailabilityService(availabilityRepo, ledgerRepo);
  stockAvailability.registerChangeSink({
    stockChanged: async (change) => {
      if (options.failNotify) throw new Error('ws down');
      notified.push(change);
    },
    itemChanged: async () => undefined,
  });

  const service = new ReceiptAdminService(receiptRepo, receiptQuery, canceller, photoService, stockAvailability);
  return { service, receipts, notified };
}

describe('ReceiptAdminService (BRIEF-104 P-6, P-7, P-8, P-10)', () => {
  it('list attaches page lines, signs photoUrl, returns nextCursor + counts, and maps InvalidReceiptCursorError to 400', async () => {
    const { service } = buildAdminHarness();
    const page = await service.list({ limit: 1 });
    expect(page.nextCursor).toBe(R1);
    expect(page.counts).toEqual({ all: 2, unpaid: 2, overdue: 0 });
    expect(page.items[0]?.photoUrl).toContain(`receipts/${R1}/p.jpg`);
    expect(page.items[0]?.receipt.lines).toHaveLength(1);

    const bad = buildAdminHarness({ throwCursor: true });
    await expect(bad.service.list({ limit: 50, cursor: R2 })).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    });

    const impossible = buildAdminHarness({ emptyHasMore: true });
    await expect(impossible.service.list({ limit: 1 })).rejects.toThrow('page.hasMore without a last receipt');
  });

  it('markPaid keeps first paidAt on replay, rejects future paidAt, and rejects cancelled receipts with 409', async () => {
    const { service, receipts } = buildAdminHarness();
    const future = new Date(Date.now() + 3_600_000).toISOString();
    await expect(service.markPaid({ receiptId: R1, input: { paidAt: future } })).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    });

    const past = '2026-12-01T10:00:00.000Z';
    const first = await service.markPaid({ receiptId: R1, input: { paidAt: past } });
    expect(first.receipt.paid).toBe(true);
    expect(first.receipt.paidAt?.toISOString()).toBe(past);

    const replay = await service.markPaid({ receiptId: R1, input: { paidAt: '2026-12-02T10:00:00.000Z' } });
    expect(replay.receipt.paidAt?.toISOString()).toBe(past);

    const cancelled = receipts.get(R2);
    if (cancelled) receipts.set(R2, { ...cancelled, cancelledAt: NOW });
    await expect(service.markPaid({ receiptId: R2, input: {} })).rejects.toMatchObject({
      status: 409,
      code: 'CONFLICT',
    });
  });

  it('cancel logs receipt.cancelled once, skips log/notify on replay, and swallows notifyStockChanged errors', async () => {
    const logged: string[] = [];
    const warned: string[] = [];
    const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation((msg: unknown) => {
      logged.push(String(msg));
    });
    const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation((msg: unknown) => {
      warned.push(String(msg));
    });
    try {
      const { service, notified } = buildAdminHarness({ failNotify: true });
      const first = await service.cancel({ receiptId: R1, actorId: ACTOR_ID });
      const second = await service.cancel({ receiptId: R1, actorId: ACTOR_ID });

      expect(first.receipt.cancelledAt).not.toBeNull();
      expect(second.receipt.cancelledAt).toEqual(first.receipt.cancelledAt);
      expect(notified).toEqual([]);
      expect(logged.filter((line) => line.includes('receipt.cancelled'))).toHaveLength(1);
      expect(warned.filter((line) => line.includes('receipt.notify_failed'))).toHaveLength(1);
    } finally {
      logSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });
});
