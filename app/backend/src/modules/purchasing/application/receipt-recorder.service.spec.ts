import type { CreateReceipt, PurchaseOrderStatus } from '@bar/contracts';
import { vi } from 'vitest';
import { StockDeductionService } from '../../inventory/application/stock-deduction.service.js';
import { StockReceiveService } from '../../inventory/application/stock-receive.service.js';
import type { IRestockRequestRepository } from '../../inventory/domain/ports/restock-request.repository.port.js';
import type { IStockAvailabilityRepository } from '../../inventory/domain/ports/stock-availability.repository.port.js';
import type {
  ILedgerEntry,
  ILedgerItem,
  IStockLedgerRepository,
} from '../../inventory/domain/ports/stock-ledger.repository.port.js';
import type { IPoItemReader } from '../domain/ports/po-item.reader.port.js';
import type { IPurchaseOrderRepository } from '../domain/ports/purchase-order.repository.port.js';
import type { IReceiptRepository } from '../domain/ports/receipt.repository.port.js';
import type { ISupplierRepository } from '../domain/ports/supplier.repository.port.js';
import type {
  IPoItemInfo,
  IPurchaseOrderLineRecord,
  IPurchaseOrderRecord,
  ISupplier,
} from '../domain/purchasing.types.js';
import type { IReceiptInsertInput, IReceiptView } from '../domain/receipt.types.js';
import { ReceiptRecorder } from './receipt-recorder.service.js';

vi.mock('@nestjs-cls/transactional', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nestjs-cls/transactional')>();
  return {
    ...actual,
    Transactional: () => (_target: unknown, _key: unknown, descriptor: PropertyDescriptor) => descriptor,
  };
});

const RECEIPT_ID = '11111111-1111-4111-8111-111111111111';
const CLIENT_KEY = '22222222-2222-4222-8222-222222222222';
const ACTOR_ID = '33333333-3333-4333-8333-333333333333';
const SUPPLIER_ID = '44444444-4444-4444-8444-444444444444';
const PO_ID = '55555555-5555-4555-8555-555555555555';
const JIM_BEAM_ID = '66666666-6666-4666-8666-666666666666';
const LIME_ID = '77777777-7777-4777-8777-777777777777';
const SODA_ID = '88888888-8888-4888-8888-888888888888';

function createFixture() {
  const events: string[] = [];
  const receipts = new Map<string, IReceiptView>();
  const insertedLedger: ILedgerEntry[] = [];
  const fulfilledRestocks: string[][] = [];

  const ledgerItems = new Map<string, ILedgerItem>([
    [
      JIM_BEAM_ID,
      {
        id: JIM_BEAM_ID,
        name: 'Jim Beam',
        category: 'A',
        isActive: true,
        auto86Enabled: true,
        quantityOnHand: '700.000',
        lowStockThreshold: '1400.000',
        averageCost: '1.0000',
      },
    ],
    [
      LIME_ID,
      {
        id: LIME_ID,
        name: 'Lime',
        category: 'B',
        isActive: true,
        auto86Enabled: false,
        quantityOnHand: '0.000',
        lowStockThreshold: null,
        averageCost: null,
      },
    ],
    [
      SODA_ID,
      {
        id: SODA_ID,
        name: 'Soda',
        category: 'C',
        isActive: true,
        auto86Enabled: false,
        quantityOnHand: '0.000',
        lowStockThreshold: null,
        averageCost: null,
      },
    ],
  ]);

  const orders = new Map<string, IPurchaseOrderRecord>([
    [
      PO_ID,
      {
        id: PO_ID,
        poNo: 'PO-0001',
        supplierId: SUPPLIER_ID,
        status: 'draft',
        sentAt: null,
        note: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
  ]);
  const poLines = new Map<string, IPurchaseOrderLineRecord[]>([
    [
      PO_ID,
      [
        {
          id: 'l1',
          poId: PO_ID,
          lineNo: 1,
          inventoryItemId: JIM_BEAM_ID,
          qtyPurchaseUnits: '2.000',
          expectedUnitCost: '8520.00',
        },
        {
          id: 'l2',
          poId: PO_ID,
          lineNo: 2,
          inventoryItemId: LIME_ID,
          qtyPurchaseUnits: '3.000',
          expectedUnitCost: '50.00',
        },
      ],
    ],
  ]);
  const items = new Map<string, IPoItemInfo>([
    [
      JIM_BEAM_ID,
      {
        id: JIM_BEAM_ID,
        name: 'Jim Beam',
        unit: 'ml',
        containerName: 'ขวด',
        containerSize: '700.000',
        purchaseUnit: 'ลัง',
        unitsPerPurchase: '8400.000',
        category: 'A',
        isActive: true,
      },
    ],
    [
      LIME_ID,
      {
        id: LIME_ID,
        name: 'Lime',
        unit: 'piece',
        containerName: null,
        containerSize: null,
        purchaseUnit: 'ถุง',
        unitsPerPurchase: '1000.000',
        category: 'B',
        isActive: true,
      },
    ],
    [
      SODA_ID,
      {
        id: SODA_ID,
        name: 'Soda',
        unit: 'piece',
        containerName: null,
        containerSize: null,
        purchaseUnit: null,
        unitsPerPurchase: null,
        category: 'C',
        isActive: true,
      },
    ],
  ]);
  const suppliers = new Map<string, ISupplier>([
    [
      SUPPLIER_ID,
      {
        id: SUPPLIER_ID,
        name: 'เจริญผล',
        contactName: null,
        phone: null,
        lineId: null,
        creditDays: 30,
        note: null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
  ]);

  const receiptRepo: IReceiptRepository = {
    findByClientKey: async (key) => {
      events.push(`findKey:${key}`);
      return [...receipts.values()].find((r) => r.clientKey === key) ?? null;
    },
    findById: async (id) => receipts.get(id) ?? null,
    insert: async (input: IReceiptInsertInput) => {
      events.push('insertReceipt');
      const po = input.poId ? orders.get(input.poId) ?? null : null;
      const supplier = input.supplierId ? suppliers.get(input.supplierId) ?? null : null;
      receipts.set(input.id, {
        id: input.id,
        clientKey: input.clientKey,
        source: input.source,
        po: po ? { id: po.id, poNo: po.poNo, status: po.status } : null,
        supplierId: input.supplierId,
        supplierName: supplier?.name ?? null,
        receivedAt: input.receivedAt,
        total: input.total,
        paymentMethod: input.paymentMethod,
        paid: input.paid,
        dueDate: input.dueDate,
        paidAt: input.paidAt,
        cancelledAt: null,
        photoKey: input.photoKey,
        lines: input.lines.map((l, idx) => ({
          id: `rl-${idx + 1}`,
          receiptId: input.id,
          lineNo: idx + 1,
          ...l,
        })),
        createdAt: input.receivedAt,
      });
    },
    lockById: async () => null,
    savePaid: async () => undefined,
    saveCancelled: async () => undefined,
    hasLaterActiveFor: async () => false,
  };

  const poRepo: IPurchaseOrderRepository = {
    nextPoNumber: async () => 'PO-0002',
    insert: async () => {
      throw new Error('unused');
    },
    lockById: async (id) => {
      events.push(`lockPo:${id}`);
      return orders.get(id) ?? null;
    },
    findLines: async (poId) => poLines.get(poId) ?? [],
    replaceAndSave: async () => {
      throw new Error('unused');
    },
    saveStatus: async (id, status: PurchaseOrderStatus, sentAt) => {
      events.push(`savePo:${status}`);
      const existing = orders.get(id);
      if (!existing) throw new Error(`PO ${id} missing`);
      const updated = { ...existing, status, sentAt };
      orders.set(id, updated);
      for (const r of receipts.values()) {
        if (r.po?.id === id) r.po = { id, poNo: updated.poNo, status };
      }
      return updated;
    },
  };

  const itemReader: IPoItemReader = {
    findByIds: async (ids) =>
      ids.flatMap((id) => {
        const found = items.get(id);
        return found ? [found] : [];
      }),
  };

  const supplierRepo: ISupplierRepository = {
    insert: async () => {
      throw new Error('unused');
    },
    findById: async (id) => suppliers.get(id) ?? null,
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
    lockItems: async (ids) => {
      events.push(`lockItems:${ids.join(',')}`);
      return ids.flatMap((id) => {
        const row = ledgerItems.get(id);
        return row ? [{ ...row }] : [];
      });
    },
    saveOnHand: async (updates) => {
      for (const update of updates) {
        const row = ledgerItems.get(update.id);
        if (row) row.quantityOnHand = update.quantityOnHand;
      }
    },
    saveAverageCost: async (updates) => {
      for (const update of updates) {
        const row = ledgerItems.get(update.id);
        if (row) row.averageCost = update.averageCost;
      }
    },
    insertEntries: async (entries) => {
      events.push('insertLedger');
      insertedLedger.push(...entries);
    },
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
    fulfilOpenFor: async (ids) => {
      fulfilledRestocks.push([...ids]);
    },
    lockActiveItems: async () => [],
    findOpenItemIds: async () => [],
    insertPending: async () => undefined,
  };

  const stockReceive = new StockReceiveService(
    new StockDeductionService(ledgerRepo, availabilityRepo),
    ledgerRepo,
    restockRepo,
  );
  const recorder = new ReceiptRecorder(receiptRepo, poRepo, itemReader, supplierRepo, stockReceive);
  return { recorder, events, receipts, orders, ledgerItems, insertedLedger, fulfilledRestocks };
}

describe('ReceiptRecorder (BRIEF-098 P-9)', () => {
  it('follows PO lock → key check → item locks → insert → stock receive → savePo(received) order', async () => {
    const { recorder, events, ledgerItems, insertedLedger, fulfilledRestocks } = createFixture();
    const input: CreateReceipt = {
      clientKey: CLIENT_KEY,
      source: 'po',
      poId: PO_ID,
      supplierId: null,
      lines: [
        { inventoryItemId: JIM_BEAM_ID, description: null, qtyPurchaseUnits: '2', lineTotal: '17040.00' },
        { inventoryItemId: LIME_ID, description: null, qtyPurchaseUnits: '3', lineTotal: '150.00' },
      ],
      paymentMethod: 'transfer',
      paid: false,
      dueDate: '2026-12-31',
      photoKey: null,
    };

    const result = await recorder.record({ id: RECEIPT_ID, input, actorId: ACTOR_ID, photoKey: null });
    expect(result.replayed).toBe(false);
    expect(result.receipt.po?.status).toBe('received');
    expect(result.receipt.total).toBe('17190.00');
    expect(ledgerItems.get(JIM_BEAM_ID)).toMatchObject({ quantityOnHand: '17500.000', averageCost: '1.0137' });
    expect(ledgerItems.get(LIME_ID)).toMatchObject({ quantityOnHand: '3000.000', averageCost: '0.0500' });
    expect(insertedLedger).toHaveLength(2);
    expect(fulfilledRestocks).toEqual([[JIM_BEAM_ID, LIME_ID]]);
    expect(events.slice(0, 4)).toEqual([
      `lockPo:${PO_ID}`,
      `findKey:${CLIENT_KEY}`,
      `lockItems:${JIM_BEAM_ID},${LIME_ID}`,
      'insertReceipt',
    ]);
    expect(events.at(-1)).toBe('savePo:received');
  });

  it('replays behind the PO lock even when the PO is already received (P-9 step 1)', async () => {
    const { recorder, orders } = createFixture();
    const input: CreateReceipt = {
      clientKey: CLIENT_KEY,
      source: 'po',
      poId: PO_ID,
      supplierId: null,
      lines: [
        { inventoryItemId: JIM_BEAM_ID, description: null, qtyPurchaseUnits: '2', lineTotal: '17040.00' },
        { inventoryItemId: LIME_ID, description: null, qtyPurchaseUnits: '3', lineTotal: '150.00' },
      ],
      paymentMethod: 'transfer',
      paid: true,
      dueDate: null,
      photoKey: null,
    };

    const first = await recorder.record({ id: RECEIPT_ID, input, actorId: ACTOR_ID, photoKey: null });
    expect(orders.get(PO_ID)?.status).toBe('received');

    const second = await recorder.record({
      id: '99999999-9999-4999-8999-999999999999',
      input,
      actorId: ACTOR_ID,
      photoKey: null,
    });
    expect(second.replayed).toBe(true);
    expect(second.receipt.id).toBe(first.receipt.id);
  });

  it('skips stock ledger writes when a cash buy has only C and expense lines while still locking C items first (P-4a, P-7)', async () => {
    const { recorder, insertedLedger, fulfilledRestocks, events } = createFixture();
    const input: CreateReceipt = {
      clientKey: CLIENT_KEY,
      source: 'cash_buy',
      poId: null,
      supplierId: null,
      lines: [
        { inventoryItemId: SODA_ID, description: null, qtyPurchaseUnits: '5', lineTotal: '100.00' },
        { inventoryItemId: null, description: 'น้ำแข็ง', qtyPurchaseUnits: null, lineTotal: '40.00' },
      ],
      paymentMethod: 'cash',
      paid: true,
      dueDate: null,
      photoKey: null,
    };

    const result = await recorder.record({ id: RECEIPT_ID, input, actorId: ACTOR_ID, photoKey: null });
    expect(result.receipt.total).toBe('140.00');
    expect(result.receipt.lines.every((l) => l.isExpense)).toBe(true);
    expect(result.receipt.lines[0]?.unitCostBase).toBeNull();
    expect(insertedLedger).toHaveLength(0);
    expect(fulfilledRestocks).toEqual([]);
    expect(events[0]).toBe(`lockItems:${SODA_ID}`);
  });
});
