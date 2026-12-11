import type { IStockItemRepository } from '../domain/ports/stock-item.repository.port.js';
import type { ILedgerEntry, ILedgerRow, IStockLedgerRepository } from '../domain/ports/stock-ledger.repository.port.js';
import type { IStockItem } from '../domain/stock-item.types.js';
import type { IAdjustCommand } from '../domain/stock-loss.types.js';
import type { StockChange } from '../domain/stock-ledger.types.js';
import type { StockAvailabilityService } from './stock-availability.service.js';
import { StockAdjustmentService } from './stock-adjustment.service.js';
import type { StockDeductionService } from './stock-deduction.service.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => () => undefined,
}));

const ITEM = '00000000-0000-4000-8000-000000000001';
const OTHER_ITEM = '00000000-0000-4000-8000-000000000002';
const STAFF = '00000000-0000-4000-8000-000000000003';
const KEY = '00000000-0000-4000-8000-000000000004';
const T0 = new Date('2026-12-11T10:00:00.000Z');

function item(fields: Partial<IStockItem> = {}): IStockItem {
  return {
    id: ITEM,
    name: 'Jameson',
    category: 'A',
    unit: 'ml',
    containerName: 'ขวด',
    containerSize: '700.000',
    lowStockThreshold: '100.000',
    auto86Enabled: true,
    purchaseUnit: null,
    unitsPerPurchase: null,
    quantityOnHand: '2100.000',
    averageCost: '1.0000',
    isActive: true,
    status: 'ok',
    createdAt: T0,
    updatedAt: T0,
    ...fields,
  };
}

const OUT_100: IAdjustCommand = {
  inventoryItemId: ITEM,
  direction: 'out',
  qty: '100',
  reason: 'expired',
  note: 'ขวดแตก',
  clientKey: KEY,
  staffId: STAFF,
};

describe('StockAdjustmentService (BRIEF-094 P-8)', () => {
  let locked: IStockItem | null;
  let stored: ILedgerRow | null;
  let moves: ILedgerEntry[][];
  let published: StockChange[];
  let service: StockAdjustmentService;

  beforeEach(() => {
    locked = item();
    stored = null;
    moves = [];
    published = [];
    const items = { lockById: async () => locked } as Partial<IStockItemRepository>;
    const ledger = { findManualAdjustment: async () => stored } as Partial<IStockLedgerRepository>;
    const deduction = {
      applyStockMoves: async (entries: ILedgerEntry[]): Promise<StockChange> => {
        moves.push(entries);
        const entry = entries[0];
        if (!entry) throw new Error('no entry');
        stored = { id: 'tx-1', inventoryItemId: entry.inventoryItemId, deltaQuantity: entry.deltaQuantity, unitCostSnapshot: '1.0000' };
        return {
          crossings: [
            { inventoryItemId: ITEM, name: 'Jameson', before: '2100.000', after: '2000.000', lowStockThreshold: null, auto86Tracked: true, lowTracked: true },
          ],
        };
      },
    } as Partial<StockDeductionService>;
    const availability = {
      notifyStockChanged: async (change: StockChange) => {
        published.push(change);
      },
    } as Partial<StockAvailabilityService>;
    service = new StockAdjustmentService(
      items as IStockItemRepository,
      ledger as IStockLedgerRepository,
      deduction as StockDeductionService,
      availability as StockAvailabilityService,
    );
  });

  it('writes one manual adjustment row with reason, note and the average cost, then publishes', async () => {
    expect(await service.adjust(OUT_100)).toEqual({ transactionId: 'tx-1', quantityOnHand: '2000.000' });
    expect(moves).toEqual([
      [
        {
          inventoryItemId: ITEM,
          txType: 'adjustment',
          deltaQuantity: '-100.000',
          unitCostSnapshot: '1.0000',
          reason: 'expired',
          notes: 'ขวดแตก',
          referenceType: 'manual',
          referenceId: KEY,
          createdBy: STAFF,
        },
      ],
    ]);
    expect(published).toHaveLength(1);
  });

  it('replays an existing row for the same key, item and amount without writing', async () => {
    stored = { id: 'tx-1', inventoryItemId: ITEM, deltaQuantity: '-100.000', unitCostSnapshot: '1.0000' };
    expect(await service.adjust(OUT_100)).toEqual({ transactionId: 'tx-1', quantityOnHand: '2100.000' });
    expect(moves).toEqual([]);
  });

  it.each([
    ['another qty', { qty: '90' }],
    ['another direction', { direction: 'in' as const }],
    ['another item', { inventoryItemId: OTHER_ITEM }],
  ])('refuses the same key with %s (409)', async (_label, change) => {
    stored = { id: 'tx-1', inventoryItemId: ITEM, deltaQuantity: '-100.000', unitCostSnapshot: '1.0000' };
    await expect(service.adjust({ ...OUT_100, ...change })).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
  });

  it.each([
    ['an unknown item', null, 'NOT_FOUND'],
    ['an archived item', item({ isActive: false }), 'INVENTORY_ITEM_ARCHIVED'],
    ['a category C item', item({ category: 'C' }), 'VALIDATION_ERROR'],
  ])('refuses %s and writes nothing', async (_label, found, code) => {
    locked = found;
    await expect(service.adjust(OUT_100)).rejects.toMatchObject({ code });
    expect(moves).toEqual([]);
  });
});
