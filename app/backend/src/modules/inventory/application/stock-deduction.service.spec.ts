import { Logger } from '@nestjs/common';
import {
  IStockAvailabilityRepository,
  type IBlockedVariantIngredient,
  type IInventoryMenuPair,
  type INewStockOverride,
  type IStockOverrideRecord,
} from '../domain/ports/stock-availability.repository.port.js';
import {
  IStockLedgerRepository,
  type ILedgerEntry,
  type ILedgerItem,
  type ILedgerRow,
  type IRecipeUse,
  type IUsageRow,
} from '../domain/ports/stock-ledger.repository.port.js';
import { StockBlockedError } from '../domain/stock-availability.errors.js';
import type { IOverrideToSettle } from '../domain/stock-count.types.js';
import { StockDeductionService } from './stock-deduction.service.js';

const ORDER = '00000000-0000-4000-8000-00000000000a';
const STAFF = '00000000-0000-4000-8000-00000000000b';
const MENU_ITEM = '00000000-0000-4000-8000-00000000000c';
const V = '00000000-0000-4000-8000-000000000101';
const N = '00000000-0000-4000-8000-000000000102';
const JAMESON = '00000000-0000-4000-8000-000000000203';
const LIME = '00000000-0000-4000-8000-000000000201';
const SYRUP = '00000000-0000-4000-8000-000000000202';
const LINE_1 = '00000000-0000-4000-8000-000000000301';
const LINE_2 = '00000000-0000-4000-8000-000000000302';

class FakeAvailability extends IStockAvailabilityRepository {
  public openOverrides: IInventoryMenuPair[] = [];
  public readonly cleared: string[][] = [];

  public async findBlockedIngredients(): Promise<IBlockedVariantIngredient[]> {
    return [];
  }

  public async findVariantIdsUsing(): Promise<string[]> {
    return [];
  }

  public async findUnclearedOverridesForItems(): Promise<IStockOverrideRecord[]> {
    return [];
  }

  public async findOpenOverridesForPairs(pairs: readonly IInventoryMenuPair[]): Promise<IInventoryMenuPair[]> {
    const openItemIds = new Set(this.openOverrides.map((open) => open.inventoryItemId));
    return pairs.filter((pair) => openItemIds.has(pair.inventoryItemId));
  }

  public async insertOverrides(_rows: readonly INewStockOverride[]): Promise<void> {}

  public async clearOpenOverrides(inventoryItemIds: readonly string[]): Promise<void> {
    this.cleared.push([...inventoryItemIds]);
  }

  public async resolveOpenOverrides(): Promise<void> {}

  public async reopenOverridesResolvedBy(): Promise<void> {}
  public async findOpenOverridesOfItems(): Promise<IOverrideToSettle[]> {
    return [];
  }
  public async settleOverridesAtCount(): Promise<void> {}
}

/** In-memory ledger that records every call, so lock order and write counts are visible. */
class FakeLedger extends IStockLedgerRepository {
  public readonly calls: string[] = [];
  public readonly entries: ILedgerEntry[] = [];
  public readonly saved: Array<Array<{ id: string; quantityOnHand: string }>> = [];
  public uses: IRecipeUse[] = [];
  public usages: IUsageRow[] = [];
  public answered = new Set<string>();
  public readonly items = new Map<string, ILedgerItem>([
    [
      JAMESON,
      {
        id: JAMESON,
        name: 'Jameson',
        category: 'A',
        isActive: true,
        auto86Enabled: true,
        quantityOnHand: '2100.000',
        lowStockThreshold: '100.000',
        averageCost: '1.1143',
      },
    ],
    [
      LIME,
      {
        id: LIME,
        name: 'Lime',
        category: 'C',
        isActive: true,
        auto86Enabled: false,
        quantityOnHand: '0.000',
        lowStockThreshold: null,
        averageCost: null,
      },
    ],
    [
      SYRUP,
      {
        id: SYRUP,
        name: 'Syrup',
        category: 'B',
        isActive: false,
        auto86Enabled: false,
        quantityOnHand: '500.000',
        lowStockThreshold: null,
        averageCost: '0.2000',
      },
    ],
  ]);

  public async recipeUsesFor(variantIds: string[]): Promise<IRecipeUse[]> {
    this.calls.push(`recipe ${variantIds.length}`);
    return this.uses.filter((use) => variantIds.includes(use.variantId));
  }

  public async lockItems(itemIds: string[]): Promise<ILedgerItem[]> {
    this.calls.push(`lock ${itemIds.join(',')}`);
    return itemIds.flatMap((id) => {
      const item = this.items.get(id);
      return item ? [item] : [];
    });
  }

  public async saveOnHand(updates: Array<{ id: string; quantityOnHand: string }>): Promise<void> {
    this.calls.push('save');
    this.saved.push(updates);
  }

  public async saveAverageCost(): Promise<void> {}

  public async insertEntries(entries: ILedgerEntry[]): Promise<void> {
    this.calls.push('insert');
    this.entries.push(...entries);
  }

  public async usageRowsFor(orderItemIds: string[]): Promise<IUsageRow[]> {
    return this.usages.filter((usage) => orderItemIds.includes(usage.orderItemId));
  }

  public async answeredLineIds(): Promise<Set<string>> {
    return this.answered;
  }

  public async findOpenLoss(): Promise<ILedgerRow | null> {
    return null;
  }

  public async findManualAdjustment(): Promise<ILedgerRow | null> {
    return null;
  }

  public async purchaseRowsFor(): Promise<ILedgerRow[]> {
    return [];
  }
}

describe('StockDeductionService', () => {
  let ledger: FakeLedger;
  let availability: FakeAvailability;
  let service: StockDeductionService;

  beforeEach(() => {
    ledger = new FakeLedger();
    availability = new FakeAvailability();
    ledger.uses = [
      { variantId: V, inventoryItemId: JAMESON, quantity: '45.000' },
      { variantId: V, inventoryItemId: LIME, quantity: '1.000' },
      { variantId: V, inventoryItemId: SYRUP, quantity: '10.000' },
    ];
    service = new StockDeductionService(ledger, availability);
  });

  describe('deductForOrder (P-5, P-6, P-8, P-9)', () => {
    it('locks every recipe item once in id order, after the recipe read, then writes one usage row per tracked item', async () => {
      const deduction = await service.deductForOrder(
        ORDER,
        [{ orderItemId: LINE_1, variantId: V, menuItemId: MENU_ITEM, quantity: 2 }],
        STAFF,
      );

      expect(ledger.calls).toEqual(['recipe 1', `lock ${LIME},${SYRUP},${JAMESON}`, 'insert', 'save']);
      expect(ledger.entries).toEqual([
        {
          inventoryItemId: JAMESON,
          txType: 'usage',
          deltaQuantity: '-90.000',
          unitCostSnapshot: '1.1143',
          reason: null,
          notes: null,
          referenceType: 'order_item',
          referenceId: LINE_1,
          createdBy: STAFF,
        },
      ]);
      expect(ledger.saved).toEqual([[{ id: JAMESON, quantityOnHand: '2010.000' }]]);
      expect(deduction).toEqual({
        orderId: ORDER,
        deltas: [{ itemId: JAMESON, delta: '-90.000' }],
        crossings: [
          {
            inventoryItemId: JAMESON,
            name: 'Jameson',
            before: '2100.000',
            after: '2010.000',
            lowStockThreshold: '100.000',
            auto86Tracked: true,
            lowTracked: true,
          },
        ],
      });
    });

    it('sums two lines of one item before the single save, one usage row per line', async () => {
      await service.deductForOrder(
        ORDER,
        [
          { orderItemId: LINE_1, variantId: V, menuItemId: MENU_ITEM, quantity: 2 },
          { orderItemId: LINE_2, variantId: V, menuItemId: MENU_ITEM, quantity: 1 },
        ],
        null,
      );
      expect(ledger.entries.map((entry) => [entry.referenceId, entry.deltaQuantity, entry.createdBy])).toEqual([
        [LINE_1, '-90.000', null],
        [LINE_2, '-45.000', null],
      ]);
      expect(ledger.saved).toEqual([[{ id: JAMESON, quantityOnHand: '1965.000' }]]);
    });

    it('a variant with no recipe locks nothing and writes nothing', async () => {
      const deduction = await service.deductForOrder(
        ORDER,
        [{ orderItemId: LINE_1, variantId: N, menuItemId: MENU_ITEM, quantity: 1 }],
        STAFF,
      );
      expect(ledger.calls).toEqual(['recipe 1']);
      expect(deduction.deltas).toEqual([]);
      expect(deduction.crossings).toEqual([]);
    });

    it('only untracked or archived items → locked, but nothing written', async () => {
      ledger.uses = ledger.uses.filter((use) => use.inventoryItemId !== JAMESON);
      await service.deductForOrder(
        ORDER,
        [{ orderItemId: LINE_1, variantId: V, menuItemId: MENU_ITEM, quantity: 1 }],
        STAFF,
      );
      expect(ledger.calls).toEqual(['recipe 1', `lock ${LIME},${SYRUP}`]);
    });

    it('lets stock go negative when before > 0 and keeps a null cost null', async () => {
      ledger.items.set(JAMESON, {
        id: JAMESON,
        name: 'Jameson',
        category: 'A',
        isActive: true,
        auto86Enabled: true,
        quantityOnHand: '30.000',
        lowStockThreshold: null,
        averageCost: null,
      });
      await service.deductForOrder(
        ORDER,
        [{ orderItemId: LINE_1, variantId: V, menuItemId: MENU_ITEM, quantity: 1 }],
        STAFF,
      );
      expect(ledger.saved).toEqual([[{ id: JAMESON, quantityOnHand: '-15.000' }]]);
      expect(ledger.entries[0]?.unitCostSnapshot).toBeNull();
    });

    it('throws StockBlockedError before any write when locked qty <= 0 with no open override (BRIEF-090 P-5)', async () => {
      ledger.items.set(JAMESON, {
        id: JAMESON,
        name: 'Jameson',
        category: 'A',
        isActive: true,
        auto86Enabled: true,
        quantityOnHand: '0.000',
        lowStockThreshold: '100.000',
        averageCost: '1.1143',
      });

      await expect(
        service.deductForOrder(ORDER, [{ orderItemId: LINE_1, variantId: V, menuItemId: MENU_ITEM, quantity: 1 }], STAFF),
      ).rejects.toThrow(StockBlockedError);
      expect(ledger.entries).toHaveLength(0);
      expect(ledger.saved).toHaveLength(0);
    });

    it('allows deduction past 0 when an open override exists on the same ingredient for a different menu item (DR-056 / BRIEF-114 P-1)', async () => {
      const OTHER_MENU = '00000000-0000-4000-8000-000000000099';
      ledger.items.set(JAMESON, {
        id: JAMESON,
        name: 'Jameson',
        category: 'A',
        isActive: true,
        auto86Enabled: true,
        quantityOnHand: '0.000',
        lowStockThreshold: '100.000',
        averageCost: '1.1143',
      });
      availability.openOverrides = [{ inventoryItemId: JAMESON, menuItemId: OTHER_MENU }];

      await service.deductForOrder(
        ORDER,
        [{ orderItemId: LINE_1, variantId: V, menuItemId: MENU_ITEM, quantity: 1 }],
        STAFF,
      );
      expect(ledger.saved).toEqual([[{ id: JAMESON, quantityOnHand: '-45.000' }]]);
    });
  });

  describe('returnForVoidedLines (P-7, P-12)', () => {
    beforeEach(() => {
      ledger.usages = [{ inventoryItemId: JAMESON, orderItemId: LINE_1, deltaQuantity: '-90.000', unitCostSnapshot: '1.1143' }];
    });

    it('cancel: one + row per usage row, same snapshot and reference, stock raised under a lock', async () => {
      const change = await service.returnForVoidedLines([LINE_1], 'cancel', STAFF);
      expect(ledger.entries).toEqual([
        {
          inventoryItemId: JAMESON,
          txType: 'cancel',
          deltaQuantity: '90.000',
          unitCostSnapshot: '1.1143',
          reason: null,
          notes: null,
          referenceType: 'order_item',
          referenceId: LINE_1,
          createdBy: STAFF,
        },
      ]);
      expect(ledger.calls).toEqual([`lock ${JAMESON}`, 'insert', 'save']);
      expect(ledger.saved).toEqual([[{ id: JAMESON, quantityOnHand: '2190.000' }]]);
      expect(change.crossings).toHaveLength(1);
      expect(availability.cleared).toEqual([]);
    });

    it('clears open overrides only when stock crosses from <= 0 to > 0 (P-12)', async () => {
      ledger.items.set(JAMESON, {
        id: JAMESON,
        name: 'Jameson',
        category: 'A',
        isActive: true,
        auto86Enabled: true,
        quantityOnHand: '-90.000',
        lowStockThreshold: '100.000',
        averageCost: '1.1143',
      });
      await service.returnForVoidedLines([LINE_1], 'cancel', STAFF);
      expect(availability.cleared).toEqual([]);

      ledger.items.set(JAMESON, {
        id: JAMESON,
        name: 'Jameson',
        category: 'A',
        isActive: true,
        auto86Enabled: true,
        quantityOnHand: '0.000',
        lowStockThreshold: '100.000',
        averageCost: '1.1143',
      });
      await service.returnForVoidedLines([LINE_1], 'cancel', STAFF);
      expect(availability.cleared).toEqual([[JAMESON]]);
    });

    it('waste: a + usage row and a − waste row, no lock, no stock change, no crossings', async () => {
      const change = await service.returnForVoidedLines([LINE_1], 'waste', null);
      expect(ledger.entries.map((entry) => [entry.txType, entry.deltaQuantity, entry.unitCostSnapshot, entry.createdBy])).toEqual([
        ['usage', '90.000', '1.1143', null],
        ['waste', '-90.000', '1.1143', null],
      ]);
      expect(ledger.calls).toEqual(['insert']);
      expect(change).toEqual({ crossings: [] });
    });

    it('a line already answered is never given back twice', async () => {
      ledger.answered = new Set([LINE_1]);
      await service.returnForVoidedLines([LINE_1], 'cancel', STAFF);
      expect(ledger.calls).toEqual([]);
    });

    it('a line with no usage rows, or no lines at all, writes nothing', async () => {
      await service.returnForVoidedLines([LINE_2], 'cancel', STAFF);
      await service.returnForVoidedLines([], 'waste', STAFF);
      expect(ledger.calls).toEqual([]);
    });

    it('takes the amount from the usage rows, not the current recipe', async () => {
      ledger.uses = [{ variantId: V, inventoryItemId: JAMESON, quantity: '60.000' }];
      await service.returnForVoidedLines([LINE_1], 'cancel', STAFF);
      expect(ledger.entries[0]?.deltaQuantity).toBe('90.000');
    });
  });

  describe('applyStockMoves (BRIEF-094 P-11)', () => {
    const lossEntry = {
      inventoryItemId: JAMESON,
      txType: 'loss' as const,
      deltaQuantity: '-100.000',
      unitCostSnapshot: '1.1143',
      reason: null,
      notes: null,
      referenceType: 'container_open',
      referenceId: LINE_2,
      createdBy: STAFF,
    };

    it('locks the items itself, writes the rows as given, saves once and returns the crossings', async () => {
      const change = await service.applyStockMoves([lossEntry]);

      expect(ledger.calls).toEqual([`lock ${JAMESON}`, 'insert', 'save']);
      expect(ledger.entries).toEqual([lossEntry]);
      expect(ledger.saved).toEqual([[{ id: JAMESON, quantityOnHand: '2000.000' }]]);
      expect(change.crossings).toEqual([
        expect.objectContaining({ inventoryItemId: JAMESON, before: '2100.000', after: '2000.000' }),
      ]);
    });

    it('clears open overrides when an in move lifts stock from <= 0 to > 0 (L3)', async () => {
      ledger.items.set(JAMESON, {
        id: JAMESON,
        name: 'Jameson',
        category: 'A',
        isActive: true,
        auto86Enabled: true,
        quantityOnHand: '0.000',
        lowStockThreshold: '100.000',
        averageCost: '1.1143',
      });
      await service.applyStockMoves([{ ...lossEntry, txType: 'adjustment', deltaQuantity: '100.000', reason: 'other' }]);
      expect(availability.cleared).toEqual([[JAMESON]]);
    });

    it('writes nothing for no entries', async () => {
      expect(await service.applyStockMoves([])).toEqual({ crossings: [] });
      expect(ledger.calls).toEqual([]);
    });
  });

  describe('logDeducted (P-10)', () => {
    it('logs only when stock moved', () => {
      const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
      service.logDeducted({ orderId: ORDER, deltas: [], crossings: [] });
      service.logDeducted({ orderId: ORDER, deltas: [{ itemId: JAMESON, delta: '-90.000' }], crossings: [] });
      expect(log).toHaveBeenCalledTimes(1);
      expect(log.mock.calls[0]?.[0]).toBe(`stock.deducted {"orderId":"${ORDER}","itemIds":["${JAMESON}"],"deltas":["-90.000"]}`);
    });
  });
});
