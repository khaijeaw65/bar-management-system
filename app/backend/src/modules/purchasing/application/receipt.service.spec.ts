import { Logger } from '@nestjs/common';
import type { CreateReceipt } from '@bar/contracts';
import { vi } from 'vitest';
import { DomainException } from '../../../common/domain-exception.js';
import { FakeStorage, asStorage } from '../../../../test/fake-storage.js';
import { StockAvailabilityService } from '../../inventory/application/stock-availability.service.js';
import { StockDeductionService } from '../../inventory/application/stock-deduction.service.js';
import { StockReceiveService } from '../../inventory/application/stock-receive.service.js';
import type { IRestockRequestRepository } from '../../inventory/domain/ports/restock-request.repository.port.js';
import type { IStockAvailabilityRepository } from '../../inventory/domain/ports/stock-availability.repository.port.js';
import type { IStockLedgerRepository } from '../../inventory/domain/ports/stock-ledger.repository.port.js';
import type { StockChange } from '../../inventory/domain/stock-ledger.types.js';
import type { IPoItemReader } from '../domain/ports/po-item.reader.port.js';
import type { IPurchaseOrderRepository } from '../domain/ports/purchase-order.repository.port.js';
import type { IReceiptRepository } from '../domain/ports/receipt.repository.port.js';
import type { ISupplierRepository } from '../domain/ports/supplier.repository.port.js';
import { ReceiptKeyTakenError } from '../domain/receipt.errors.js';
import type { IReceiptInsertInput, IReceiptView } from '../domain/receipt.types.js';
import { ReceiptPhotoService } from './receipt-photo.service.js';
import { ReceiptRecorder } from './receipt-recorder.service.js';
import { ReceiptService } from './receipt.service.js';

vi.mock('@nestjs-cls/transactional', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nestjs-cls/transactional')>();
  return {
    ...actual,
    Transactional: () => (_target: unknown, _key: unknown, descriptor: PropertyDescriptor) => descriptor,
  };
});

const NOW = new Date('2026-12-11T14:00:00.000Z');
const CLIENT_KEY = '22222222-2222-4222-8222-222222222222';
const ACTOR_ID = '33333333-3333-4333-8333-333333333333';

function makeCashBuyInput(photoKey: string | null): CreateReceipt {
  return {
    clientKey: CLIENT_KEY,
    source: 'cash_buy',
    poId: null,
    supplierId: null,
    lines: [{ inventoryItemId: null, description: 'น้ำแข็ง', qtyPurchaseUnits: null, lineTotal: '40.00' }],
    paymentMethod: 'cash',
    paid: true,
    dueDate: null,
    photoKey,
  };
}

function buildHarness(options: { throwKeyTakenOnInsert?: boolean; seedBeforeRecord?: boolean; failNotify?: boolean } = {}) {
  const storage = new FakeStorage();
  const receipts = new Map<string, IReceiptView>();
  const notifiedChanges: StockChange[] = [];
  let keyReads = 0;

  const receiptRepo: IReceiptRepository = {
    findByClientKey: async (key) => {
      keyReads += 1;
      if (options.seedBeforeRecord && keyReads === 2 && receipts.size === 0) {
        const winner: IReceiptView = {
          id: '11111111-1111-4111-8111-111111111111',
          clientKey: key,
          source: 'cash_buy',
          po: null,
          supplierId: null,
          supplierName: null,
          receivedAt: NOW,
          total: '40.00',
          paymentMethod: 'cash',
          paid: true,
          dueDate: null,
          paidAt: NOW,
          cancelledAt: null,
          photoKey: 'receipts/11111111-1111-4111-8111-111111111111/winner.jpg',
          lines: [
            {
              id: 'rl-1',
              receiptId: '11111111-1111-4111-8111-111111111111',
              lineNo: 1,
              inventoryItemId: null,
              description: 'น้ำแข็ง',
              qtyPurchaseUnits: null,
              qtyBaseUnits: null,
              lineTotal: '40.00',
              unitCostBase: null,
              isExpense: true,
              overOrdered: false,
            },
          ],
          createdAt: NOW,
        };
        receipts.set(winner.id, winner);
      }
      return [...receipts.values()].find((r) => r.clientKey === key) ?? null;
    },
    findById: async (id) => receipts.get(id) ?? null,
    insert: async (input: IReceiptInsertInput) => {
      if (options.throwKeyTakenOnInsert) {
        const winner: IReceiptView = {
          id: '11111111-1111-4111-8111-111111111111',
          clientKey: input.clientKey,
          source: 'cash_buy',
          po: null,
          supplierId: null,
          supplierName: null,
          receivedAt: NOW,
          total: '40.00',
          paymentMethod: 'cash',
          paid: true,
          dueDate: null,
          paidAt: NOW,
          cancelledAt: null,
          photoKey: 'receipts/11111111-1111-4111-8111-111111111111/winner.jpg',
          lines: [],
          createdAt: NOW,
        };
        receipts.set(winner.id, winner);
        throw new ReceiptKeyTakenError(input.clientKey);
      }
      receipts.set(input.id, {
        id: input.id,
        clientKey: input.clientKey,
        source: input.source,
        po: null,
        supplierId: input.supplierId,
        supplierName: null,
        receivedAt: input.receivedAt,
        total: input.total,
        paymentMethod: input.paymentMethod,
        paid: input.paid,
        dueDate: input.dueDate,
        paidAt: input.paidAt,
        cancelledAt: null,
        photoKey: input.photoKey,
        lines: input.lines.map((l, idx) => ({ id: `rl-${idx + 1}`, receiptId: input.id, lineNo: idx + 1, ...l })),
        createdAt: input.receivedAt,
      });
    },
    lockById: async () => null,
    savePaid: async () => undefined,
    saveCancelled: async () => undefined,
    hasLaterActiveFor: async () => false,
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
    saveStatus: async () => {
      throw new Error('unused');
    },
  };
  const itemReader: IPoItemReader = { findByIds: async () => [] };
  const supplierRepo: ISupplierRepository = {
    insert: async () => {
      throw new Error('unused');
    },
    findById: async () => null,
    findByIds: async () => [],
    lockById: async () => null,
    update: async () => {
      throw new Error('unused');
    },
    archive: async () => {
      throw new Error('unused');
    },
    listActive: async () => [],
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

  const photoService = new ReceiptPhotoService(asStorage(storage), { now: () => NOW });
  const stockReceive = new StockReceiveService(
    new StockDeductionService(ledgerRepo, availabilityRepo),
    ledgerRepo,
    restockRepo,
  );
  const recorder = new ReceiptRecorder(receiptRepo, poRepo, itemReader, supplierRepo, stockReceive);
  const stockAvailability = new StockAvailabilityService(availabilityRepo, ledgerRepo);
  stockAvailability.registerChangeSink({
    itemChanged: async () => undefined,
    stockChanged: async (change) => {
      if (options.failNotify) throw new Error('socket down');
      notifiedChanges.push(change);
    },
  });
  const service = new ReceiptService(receiptRepo, photoService, recorder, stockAvailability);
  return { service, photoService, storage, receipts, notifiedChanges };
}

describe('ReceiptService (BRIEF-098 P-11, P-12)', () => {
  it('commits receipt, moves photo out of tmp/, signs photoUrl, logs receipt.saved, and survives notify failure', async () => {
    const { service, photoService, storage } = buildHarness({ failNotify: true });
    const slot = await photoService.createUploadUrl({ contentType: 'image/jpeg' });
    storage.upload(slot.key, 1024, 'image/jpeg');

    const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    const result = await service.create({ input: makeCashBuyInput(slot.key), actorId: ACTOR_ID });

    expect(storage.objects.has(slot.key)).toBe(false);
    expect(storage.keys(`receipts/${result.receipt.id}/`)).toHaveLength(1);
    expect(result.photoUrl).toContain(`receipts/${result.receipt.id}/`);
    expect(logSpy).toHaveBeenCalledWith(
      `receipt.saved ${JSON.stringify({ receiptId: result.receipt.id, source: 'cash_buy', lineCount: 1, total: '40.00' })}`,
    );
    expect(warnSpy).toHaveBeenCalledWith(`receipt.notify_failed ${JSON.stringify({ receiptId: result.receipt.id })}`);
    logSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('rejects empty-string photoKey ("") with 400 VALIDATION_ERROR instead of treating it as null (P-10 rule 13)', async () => {
    const { service, receipts } = buildHarness();
    const error = await service.create({ input: makeCashBuyInput(''), actorId: ACTOR_ID }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(DomainException);
    expect((error as DomainException).code).toBe('VALIDATION_ERROR');
    expect((error as DomainException).getStatus()).toBe(400);
    expect(receipts.size).toBe(0);
  });

  it('discards its copied photo and replays after ReceiptKeyTakenError (TX-3) without notifying', async () => {
    const { service, photoService, storage, notifiedChanges } = buildHarness({ throwKeyTakenOnInsert: true });
    const slot = await photoService.createUploadUrl({ contentType: 'image/jpeg' });
    storage.upload(slot.key, 1024, 'image/jpeg');

    const result = await service.create({ input: makeCashBuyInput(slot.key), actorId: ACTOR_ID });

    expect(result.receipt.id).toBe('11111111-1111-4111-8111-111111111111');
    expect(result.photoUrl).toContain('winner.jpg');
    expect(storage.keys('receipts/')).toEqual([]);
    expect(notifiedChanges).toEqual([]);
  });

  it('discards its copied photo on locked replay (P-9 step 1) and returns 409 IDEMPOTENCY_KEY_REUSED on target mismatch', async () => {
    const { service, photoService, storage, notifiedChanges } = buildHarness({ seedBeforeRecord: true });
    const slot = await photoService.createUploadUrl({ contentType: 'image/jpeg' });
    storage.upload(slot.key, 1024, 'image/jpeg');

    const replayed = await service.create({ input: makeCashBuyInput(slot.key), actorId: ACTOR_ID });
    expect(replayed.receipt.id).toBe('11111111-1111-4111-8111-111111111111');
    expect(storage.keys('receipts/')).toEqual([]);
    expect(notifiedChanges).toEqual([]);

    const mismatchError = await service
      .create({
        input: { ...makeCashBuyInput(null), supplierId: '99999999-9999-4999-8999-999999999999' },
        actorId: ACTOR_ID,
      })
      .catch((caught: unknown) => caught);
    expect(mismatchError).toBeInstanceOf(DomainException);
    expect((mismatchError as DomainException).code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect((mismatchError as DomainException).getStatus()).toBe(409);
  });
});
