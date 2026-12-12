import type { IRestockRequestRepository } from '../domain/ports/restock-request.repository.port.js';
import type { IStockAvailabilityRepository } from '../domain/ports/stock-availability.repository.port.js';
import type {
  ILedgerEntry,
  ILedgerItem,
  ILedgerRow,
  IStockLedgerRepository,
} from '../domain/ports/stock-ledger.repository.port.js';
import { StockDeductionService } from './stock-deduction.service.js';
import { StockReceiveService } from './stock-receive.service.js';

const RECEIPT_ID = '11111111-1111-4111-8111-111111111111';
const ACTOR_ID = '22222222-2222-4222-8222-222222222222';
const JIM_BEAM_ID = '33333333-3333-4333-8333-333333333333';
const LIME_ID = '44444444-4444-4444-8444-444444444444';

function buildFixture() {
  const items = new Map<string, ILedgerItem>([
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
  ]);

  const insertedLedger: ILedgerEntry[] = [];
  const purchaseRows: ILedgerRow[] = [];
  const lockCalls: string[][] = [];
  const clearedOverrides: string[][] = [];
  const fulfilledRestocks: string[][] = [];
  const averageUpdates: Array<{ id: string; averageCost: string }> = [];

  const ledgerRepo: IStockLedgerRepository = {
    recipeUsesFor: async () => [],
    lockItems: async (ids) => {
      lockCalls.push([...ids]);
      return ids.flatMap((id) => {
        const item = items.get(id);
        return item ? [{ ...item }] : [];
      });
    },
    saveOnHand: async (updates) => {
      for (const update of updates) {
        const row = items.get(update.id);
        if (row) row.quantityOnHand = update.quantityOnHand;
      }
    },
    saveAverageCost: async (updates) => {
      averageUpdates.push(...updates);
      for (const update of updates) {
        const row = items.get(update.id);
        if (row) row.averageCost = update.averageCost;
      }
    },
    insertEntries: async (entries) => {
      insertedLedger.push(...entries);
    },
    findOpenLoss: async () => null,
    findManualAdjustment: async () => null,
    usageRowsFor: async () => [],
    answeredLineIds: async () => new Set(),
    purchaseRowsFor: async () => [...purchaseRows],
  };

  const availabilityRepo: IStockAvailabilityRepository = {
    findBlockedIngredients: async () => [],
    findVariantIdsUsing: async () => [],
    findOpenOverridesForPairs: async () => [],
    findUnclearedOverridesForItems: async () => [],
    insertOverrides: async () => undefined,
    clearOpenOverrides: async (itemIds) => {
      clearedOverrides.push([...itemIds]);
    },
    resolveOpenOverrides: async () => undefined,
    reopenOverridesResolvedBy: async () => undefined,
    findOpenOverridesOfItems: async () => [],
    settleOverridesAtCount: async () => undefined,
  };

  const restockRepo: IRestockRequestRepository = {
    fulfilOpenFor: async (itemIds) => {
      fulfilledRestocks.push([...itemIds]);
    },
    lockActiveItems: async () => [],
    findOpenItemIds: async () => [],
    insertPending: async () => undefined,
  };

  const deduction = new StockDeductionService(ledgerRepo, availabilityRepo);
  const service = new StockReceiveService(deduction, ledgerRepo, restockRepo);
  return { service, items, insertedLedger, purchaseRows, lockCalls, clearedOverrides, fulfilledRestocks, averageUpdates };
}

describe('StockReceiveService (BRIEF-098 P-4a, P-4, P-5)', () => {
  it('lockItems locks deduplicated ids in ascending order and skips empty input', async () => {
    const { service, lockCalls } = buildFixture();
    await service.lockItems([]);
    expect(lockCalls).toEqual([]);

    await service.lockItems([LIME_ID, JIM_BEAM_ID, LIME_ID]);
    expect(lockCalls).toEqual([[JIM_BEAM_ID, LIME_ID]]);
  });

  it('computes X4 average cost before moving stock, writes purchase ledger rows, updates on-hand + average cost, clears overrides on <=0->positive, and fulfils restock requests', async () => {
    const { service, items, insertedLedger, clearedOverrides, fulfilledRestocks } = buildFixture();

    const change = await service.receive({
      receiptId: RECEIPT_ID,
      actorId: ACTOR_ID,
      lines: [
        { inventoryItemId: JIM_BEAM_ID, qtyBase: '16800.000', unitCostBase: '1.0143' },
        { inventoryItemId: LIME_ID, qtyBase: '3000.000', unitCostBase: '0.0500' },
      ],
    });

    expect(items.get(JIM_BEAM_ID)).toMatchObject({
      quantityOnHand: '17500.000',
      averageCost: '1.0137',
    });
    expect(items.get(LIME_ID)).toMatchObject({
      quantityOnHand: '3000.000',
      averageCost: '0.0500',
    });

    expect(insertedLedger).toEqual([
      {
        inventoryItemId: JIM_BEAM_ID,
        txType: 'purchase',
        deltaQuantity: '16800.000',
        unitCostSnapshot: '1.0143',
        reason: null,
        notes: null,
        referenceType: 'stock_receipt',
        referenceId: RECEIPT_ID,
        createdBy: ACTOR_ID,
      },
      {
        inventoryItemId: LIME_ID,
        txType: 'purchase',
        deltaQuantity: '3000.000',
        unitCostSnapshot: '0.0500',
        reason: null,
        notes: null,
        referenceType: 'stock_receipt',
        referenceId: RECEIPT_ID,
        createdBy: ACTOR_ID,
      },
    ]);

    expect(clearedOverrides).toEqual([[LIME_ID]]);
    expect(fulfilledRestocks).toEqual([[JIM_BEAM_ID, LIME_ID]]);
    expect(change.crossings).toHaveLength(2);
  });

  it('returns empty change and performs no writes when lines is empty', async () => {
    const { service, insertedLedger, lockCalls, fulfilledRestocks } = buildFixture();
    const change = await service.receive({ receiptId: RECEIPT_ID, actorId: ACTOR_ID, lines: [] });
    expect(change).toEqual({ crossings: [] });
    expect(insertedLedger).toEqual([]);
    expect(lockCalls).toEqual([]);
    expect(fulfilledRestocks).toEqual([]);
  });

  it('reverseReceive returns empty change when receipt has no purchase ledger rows', async () => {
    const { service, insertedLedger, lockCalls, averageUpdates } = buildFixture();
    const change = await service.reverseReceive({ receiptId: RECEIPT_ID, actorId: ACTOR_ID });
    expect(change).toEqual({ crossings: [] });
    expect(insertedLedger).toEqual([]);
    expect(lockCalls).toEqual([]);
    expect(averageUpdates).toEqual([]);
  });

  it('reverseReceive locks items, writes negative purchase rows with reason receipt_cancel, restores P-5 inverse average where changed, and triggers crossing', async () => {
    const { service, items, insertedLedger, purchaseRows, lockCalls, averageUpdates } = buildFixture();
    const jb = items.get(JIM_BEAM_ID);
    const lime = items.get(LIME_ID);
    if (jb) {
      jb.quantityOnHand = '17500.000';
      jb.averageCost = '1.0137';
    }
    if (lime) {
      lime.quantityOnHand = '3000.000';
      lime.averageCost = '0.0500';
    }
    purchaseRows.push(
      { id: 'row-1', inventoryItemId: JIM_BEAM_ID, deltaQuantity: '16800.000', unitCostSnapshot: '1.0143' },
      { id: 'row-2', inventoryItemId: LIME_ID, deltaQuantity: '3000.000', unitCostSnapshot: '0.0500' },
    );

    const change = await service.reverseReceive({ receiptId: RECEIPT_ID, actorId: ACTOR_ID });

    expect(lockCalls).toEqual([[JIM_BEAM_ID, LIME_ID], [JIM_BEAM_ID, LIME_ID]]);
    expect(items.get(JIM_BEAM_ID)).toMatchObject({ quantityOnHand: '700.000', averageCost: '0.9993' });
    expect(items.get(LIME_ID)).toMatchObject({ quantityOnHand: '0.000', averageCost: '0.0500' });
    expect(averageUpdates).toEqual([{ id: JIM_BEAM_ID, averageCost: '0.9993' }]);
    expect(insertedLedger).toEqual([
      {
        inventoryItemId: JIM_BEAM_ID,
        txType: 'purchase',
        deltaQuantity: '-16800.000',
        unitCostSnapshot: '1.0143',
        reason: 'receipt_cancel',
        notes: null,
        referenceType: 'stock_receipt',
        referenceId: RECEIPT_ID,
        createdBy: ACTOR_ID,
      },
      {
        inventoryItemId: LIME_ID,
        txType: 'purchase',
        deltaQuantity: '-3000.000',
        unitCostSnapshot: '0.0500',
        reason: 'receipt_cancel',
        notes: null,
        referenceType: 'stock_receipt',
        referenceId: RECEIPT_ID,
        createdBy: ACTOR_ID,
      },
    ]);
    expect(change.crossings).toHaveLength(2);
  });
});
