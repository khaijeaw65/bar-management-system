import { Logger } from '@nestjs/common';
import type { CreateReceipt } from '@bar/contracts';
import { vi } from 'vitest';
import type { StockAvailabilityService } from '../../inventory/application/stock-availability.service.js';
import type { IReceiptRepository } from '../domain/ports/receipt.repository.port.js';
import { ReceiptKeyTakenError } from '../domain/receipt.errors.js';
import type { IAttachedReceiptPhoto, IReceiptView, IRecordReceiptResult } from '../domain/receipt.types.js';
import type { ReceiptPhotoService } from './receipt-photo.service.js';
import type { ReceiptRecorder } from './receipt-recorder.service.js';
import { ReceiptService } from './receipt.service.js';

const CLIENT_KEY = '22222222-2222-4222-8222-222222222222';
const RECEIPT_ID = '11111111-1111-4111-8111-111111111111';
const ACTOR_ID = '33333333-3333-4333-8333-333333333333';

const BASE_INPUT: CreateReceipt = {
  clientKey: CLIENT_KEY,
  source: 'cash_buy',
  poId: null,
  supplierId: null,
  lines: [{ inventoryItemId: null, description: 'น้ำแข็ง', qtyPurchaseUnits: null, lineTotal: '40.00' }],
  paymentMethod: 'cash',
  paid: true,
  dueDate: null,
  photoKey: 'tmp/00000000-0000-4000-8000-000000000001.jpg',
};

const STORED_RECEIPT: IReceiptView = {
  id: RECEIPT_ID,
  clientKey: CLIENT_KEY,
  source: 'cash_buy',
  po: null,
  supplierId: null,
  supplierName: null,
  receivedAt: new Date('2026-12-11T14:00:00.000Z'),
  total: '40.00',
  paymentMethod: 'cash',
  paid: true,
  dueDate: null,
  paidAt: new Date('2026-12-11T14:00:00.000Z'),
  photoKey: `receipts/${RECEIPT_ID}/abc.jpg`,
  lines: [
    {
      id: 'rl-1',
      receiptId: RECEIPT_ID,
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
  createdAt: new Date('2026-12-11T14:00:00.000Z'),
};

describe('ReceiptService (BRIEF-098 P-11, P-12)', () => {
  it('runs attach → record → sign → release → log → notify in P-11 order and survives notify failure', async () => {
    const order: string[] = [];
    const repo: IReceiptRepository = {
      findByClientKey: async () => null,
      insert: async () => undefined,
      findById: async () => null,
    };
    const photoService = {
      attach: async (_id: string, tmpKey: string): Promise<IAttachedReceiptPhoto> => {
        order.push('attach');
        return { key: `receipts/${RECEIPT_ID}/abc.jpg`, tmpKey };
      },
      discard: async () => {
        order.push('discard');
      },
      release: async () => {
        order.push('release');
      },
      signReadUrl: async (key: string | null) => {
        order.push('sign');
        return key ? `https://signed/${key}` : null;
      },
      createUploadUrl: async () => ({ url: 'u', fields: {}, key: 'k', expiresAt: 'e' }),
    } as unknown as ReceiptPhotoService;
    const recorder = {
      record: async (): Promise<IRecordReceiptResult> => {
        order.push('record');
        return { receipt: STORED_RECEIPT, replayed: false, change: { crossings: [] } };
      },
    } as unknown as ReceiptRecorder;
    const availability = {
      notifyStockChanged: async () => {
        order.push('notify');
        throw new Error('socket down');
      },
    } as unknown as StockAvailabilityService;

    const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {
      order.push('log');
    });
    const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    const service = new ReceiptService(repo, photoService, recorder, availability);
    const result = await service.create({ input: BASE_INPUT, actorId: ACTOR_ID });

    expect(result.receipt.id).toBe(RECEIPT_ID);
    expect(result.photoUrl).toBe(`https://signed/receipts/${RECEIPT_ID}/abc.jpg`);
    expect(order).toEqual(['attach', 'record', 'sign', 'release', 'log', 'notify']);
    expect(logSpy).toHaveBeenCalledWith(
      `receipt.saved ${JSON.stringify({ receiptId: RECEIPT_ID, source: 'cash_buy', lineCount: 1, total: '40.00' })}`,
    );
    expect(warnSpy).toHaveBeenCalledWith(`receipt.notify_failed ${JSON.stringify({ receiptId: RECEIPT_ID })}`);
    logSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('discards copy once and replays after ReceiptKeyTakenError (TX-3) without logging or notifying', async () => {
    let findCalls = 0;
    let discardCalls = 0;
    let notifyCalls = 0;
    const repo: IReceiptRepository = {
      findByClientKey: async () => {
        findCalls += 1;
        return findCalls === 1 ? null : STORED_RECEIPT;
      },
      insert: async () => undefined,
      findById: async () => null,
    };
    const photoService = {
      attach: async (_id: string, tmpKey: string) => ({ key: 'receipts/new/dup.jpg', tmpKey }),
      discard: async () => {
        discardCalls += 1;
      },
      release: async () => undefined,
      signReadUrl: async (key: string | null) => (key ? `https://resigned/${key}` : null),
    } as unknown as ReceiptPhotoService;
    const recorder = {
      record: async () => {
        throw new ReceiptKeyTakenError(CLIENT_KEY);
      },
    } as unknown as ReceiptRecorder;
    const availability = {
      notifyStockChanged: async () => {
        notifyCalls += 1;
      },
    } as unknown as StockAvailabilityService;

    const service = new ReceiptService(repo, photoService, recorder, availability);
    const result = await service.create({ input: BASE_INPUT, actorId: ACTOR_ID });

    expect(result.receipt.id).toBe(RECEIPT_ID);
    expect(result.photoUrl).toBe(`https://resigned/receipts/${RECEIPT_ID}/abc.jpg`);
    expect(discardCalls).toBe(1);
    expect(notifyCalls).toBe(0);
  });

  it('discards copy once on locked replay (P-9 step 1) and throws 409 IDEMPOTENCY_KEY_REUSED on target mismatch', async () => {
    let discardCalls = 0;
    const repo: IReceiptRepository = {
      findByClientKey: async () => null,
      insert: async () => undefined,
      findById: async () => null,
    };
    const photoService = {
      attach: async (_id: string, tmpKey: string) => ({ key: 'receipts/new/dup.jpg', tmpKey }),
      discard: async () => {
        discardCalls += 1;
      },
      release: async () => undefined,
      signReadUrl: async () => 'https://resigned/ok',
    } as unknown as ReceiptPhotoService;
    const recorder = {
      record: async (): Promise<IRecordReceiptResult> => ({
        receipt: STORED_RECEIPT,
        replayed: true,
        change: { crossings: [] },
      }),
    } as unknown as ReceiptRecorder;
    const availability = { notifyStockChanged: async () => undefined } as unknown as StockAvailabilityService;

    const service = new ReceiptService(repo, photoService, recorder, availability);
    const replayed = await service.create({ input: BASE_INPUT, actorId: ACTOR_ID });
    expect(replayed.receipt.id).toBe(RECEIPT_ID);
    expect(discardCalls).toBe(1);

    const mismatchedRepo: IReceiptRepository = {
      findByClientKey: async () => STORED_RECEIPT,
      insert: async () => undefined,
      findById: async () => null,
    };
    const mismatchService = new ReceiptService(mismatchedRepo, photoService, recorder, availability);
    const error = await mismatchService
      .create({
        input: { ...BASE_INPUT, supplierId: '99999999-9999-4999-8999-999999999999' },
        actorId: ACTOR_ID,
      })
      .catch((caught: unknown) => caught);
    expect((error as { code?: string; getStatus?: () => number }).code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect((error as { getStatus?: () => number }).getStatus?.()).toBe(409);
  });
});
