import type { PurchaseOrderStatus } from '@bar/contracts';
import { vi } from 'vitest';
import { DomainException } from '../../../common/domain-exception.js';
import { StockDeductionService } from '../../inventory/application/stock-deduction.service.js';
import { StockReceiveService } from '../../inventory/application/stock-receive.service.js';
import type { IRestockRequestRepository } from '../../inventory/domain/ports/restock-request.repository.port.js';
import type { IStockAvailabilityRepository } from '../../inventory/domain/ports/stock-availability.repository.port.js';
import type {
  ILedgerEntry,
  ILedgerItem,
  ILedgerRow,
  IStockLedgerRepository,
} from '../../inventory/domain/ports/stock-ledger.repository.port.js';
import type { IPurchaseOrderRepository } from '../domain/ports/purchase-order.repository.port.js';
import type { IReceiptRepository } from '../domain/ports/receipt.repository.port.js';
import type { IPurchaseOrderRecord } from '../domain/purchasing.types.js';
import type { IReceiptView } from '../domain/receipt.types.js';
import { ReceiptCanceller } from './receipt-canceller.service.js';

vi.mock('@nestjs-cls/transactional', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nestjs-cls/transactional')>();
  return {
    ...actual,
    Transactional: () => (_target: unknown, _key: unknown, descriptor: PropertyDescriptor) => descriptor,
  };
});

const RECEIPT_ID = '11111111-1111-4111-8111-111111111111';
const PO_ID = '22222222-2222-4222-8222-222222222222';
const ACTOR_ID = '33333333-3333-4333-8333-333333333333';
const JIM_BEAM_ID = '44444444-4444-4444-8444-444444444444';
const NOW = new Date('2026-12-11T14:00:00.000Z');
const PO_SENT_AT = new Date('2026-12-10T10:00:00.000Z');

function createHarness(options: { blocked?: boolean; alreadyCancelled?: boolean; hasPo?: boolean } = {}) {
  const events: string[] = [];
  const insertedLedger: ILedgerEntry[] = [];
  const po: IPurchaseOrderRecord = {
    id: PO_ID,
    poNo: 'PO-0001',
    supplierId: 'sup-1',
    status: 'received',
    sentAt: PO_SENT_AT,
    note: null,
    createdAt: PO_SENT_AT,
    updatedAt: NOW,
  };

  let receipt: IReceiptView = {
    id: RECEIPT_ID,
    clientKey: 'ck-1',
    source: options.hasPo === false ? 'cash_buy' : 'po',
    po: options.hasPo === false ? null : { id: PO_ID, poNo: 'PO-0001', status: 'received' },
    supplierId: 'sup-1',
    supplierName: 'เจริญผล',
    receivedAt: NOW,
    total: '17040.00',
    paymentMethod: 'transfer',
    paid: false,
    dueDate: '2026-12-31',
    paidAt: null,
    cancelledAt: options.alreadyCancelled ? NOW : null,
    photoKey: null,
    lines: [
      {
        id: 'rl-1',
        receiptId: RECEIPT_ID,
        lineNo: 1,
        inventoryItemId: JIM_BEAM_ID,
        description: 'Jim Beam',
        qtyPurchaseUnits: '2.000',
        qtyBaseUnits: '16800.000',
        lineTotal: '17040.00',
        unitCostBase: '1.0143',
        isExpense: false,
        overOrdered: false,
      },
    ],
    createdAt: NOW,
  };

  const ledgerItems = new Map<string, ILedgerItem>([
    [
      JIM_BEAM_ID,
      {
        id: JIM_BEAM_ID,
        name: 'Jim Beam',
        category: 'A',
        isActive: true,
        auto86Enabled: true,
        quantityOnHand: '17500.000',
        lowStockThreshold: '1400.000',
        averageCost: '1.0137',
      },
    ],
  ]);

  const purchaseRows: ILedgerRow[] = [
    { id: 'tx-1', inventoryItemId: JIM_BEAM_ID, deltaQuantity: '16800.000', unitCostSnapshot: '1.0143' },
  ];

  const receiptRepo: IReceiptRepository = {
    findByClientKey: async () => null,
    insert: async () => undefined,
    findById: async (id) => (id === RECEIPT_ID ? receipt : null),
    lockById: async (id) => {
      events.push(`lockReceipt:${id}`);
      if (id !== RECEIPT_ID) return null;
      return {
        id: receipt.id,
        poId: receipt.po?.id ?? null,
        paid: receipt.paid,
        paidAt: receipt.paidAt,
        cancelledAt: receipt.cancelledAt,
      };
    },
    savePaid: async () => undefined,
    saveCancelled: async (_id, cancelledAt) => {
      events.push('saveCancelled');
      receipt = { ...receipt, cancelledAt };
    },
    hasLaterActiveFor: async () => {
      events.push('hasLaterActiveFor');
      return Boolean(options.blocked);
    },
  };

  const poRepo: IPurchaseOrderRepository = {
    nextPoNumber: async () => 'PO-0001',
    insert: async () => {
      throw new Error('unused');
    },
    lockById: async (id) => {
      events.push(`lockPo:${id}`);
      return id === PO_ID ? po : null;
    },
    findLines: async () => [],
    replaceAndSave: async () => {
      throw new Error('unused');
    },
    saveStatus: async (_id, status: PurchaseOrderStatus, sentAt) => {
      events.push(`savePo:${status}`);
      po.status = status;
      po.sentAt = sentAt;
      if (receipt.po) receipt = { ...receipt, po: { ...receipt.po, status } };
      return po;
    },
  };

  const ledgerRepo: IStockLedgerRepository = {
    recipeUsesFor: async () => [],
    lockItems: async (ids) => {
      events.push(`lockItems:${ids.join(',')}`);
      return ids.flatMap((id) => {
        const item = ledgerItems.get(id);
        return item ? [{ ...item }] : [];
      });
    },
    saveOnHand: async (updates) => {
      for (const update of updates) {
        const item = ledgerItems.get(update.id);
        if (item) item.quantityOnHand = update.quantityOnHand;
      }
    },
    saveAverageCost: async (updates) => {
      for (const update of updates) {
        const item = ledgerItems.get(update.id);
        if (item) item.averageCost = update.averageCost;
      }
    },
    insertEntries: async (entries) => {
      insertedLedger.push(...entries);
    },
    findOpenLoss: async () => null,
    findManualAdjustment: async () => null,
    usageRowsFor: async () => [],
    answeredLineIds: async () => new Set(),
    purchaseRowsFor: async () => purchaseRows,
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
  return { canceller, events, insertedLedger, ledgerItems, po };
}

describe('ReceiptCanceller (BRIEF-104 P-9)', () => {
  it('locks PO -> receipt -> items, checks later active receipts, reverses stock + average cost, and reopens PO preserving sentAt', async () => {
    const { canceller, events, insertedLedger, ledgerItems, po } = createHarness();
    const result = await canceller.cancel({ receiptId: RECEIPT_ID, actorId: ACTOR_ID });

    expect(events.slice(0, 4)).toEqual([
      `lockPo:${PO_ID}`,
      `lockReceipt:${RECEIPT_ID}`,
      `lockItems:${JIM_BEAM_ID}`,
      'hasLaterActiveFor',
    ]);
    expect(events).toContain('saveCancelled');
    expect(events).toContain('savePo:sent');
    expect(result.replayed).toBe(false);
    expect(result.lineCount).toBe(1);
    expect(result.receipt.cancelledAt).not.toBeNull();
    expect(result.receipt.po).toEqual({ id: PO_ID, poNo: 'PO-0001', status: 'sent' });
    expect(po.sentAt).toEqual(PO_SENT_AT);
    expect(ledgerItems.get(JIM_BEAM_ID)).toMatchObject({ quantityOnHand: '700.000', averageCost: '0.9993' });
    expect(insertedLedger).toHaveLength(1);
    expect(insertedLedger[0]).toMatchObject({ deltaQuantity: '-16800.000', reason: 'receipt_cancel' });
  });

  it('throws 409 RECEIPT_CANCEL_BLOCKED before any stock or PO write when a later active receipt holds an item', async () => {
    const { canceller, events, insertedLedger } = createHarness({ blocked: true });
    await expect(canceller.cancel({ receiptId: RECEIPT_ID, actorId: ACTOR_ID })).rejects.toMatchObject({
      status: 409,
      code: 'RECEIPT_CANCEL_BLOCKED',
    });
    expect(insertedLedger).toEqual([]);
    expect(events).not.toContain('saveCancelled');
    expect(events).not.toContain('savePo:sent');
  });

  it('returns replayed=true without writing when receipt is already cancelled', async () => {
    const { canceller, events, insertedLedger } = createHarness({ alreadyCancelled: true });
    const result = await canceller.cancel({ receiptId: RECEIPT_ID, actorId: ACTOR_ID });
    expect(result.replayed).toBe(true);
    expect(result.change).toEqual({ crossings: [] });
    expect(insertedLedger).toEqual([]);
    expect(events).not.toContain('saveCancelled');
  });

  it('throws 404 NOT_FOUND when receipt does not exist', async () => {
    const { canceller } = createHarness();
    await expect(canceller.cancel({ receiptId: 'missing', actorId: ACTOR_ID })).rejects.toBeInstanceOf(DomainException);
  });
});
