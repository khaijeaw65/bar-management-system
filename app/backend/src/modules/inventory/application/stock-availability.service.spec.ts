import { DomainException } from '../../../common/domain-exception.js';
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
import type { OverrideResolution, VariantMenuPair } from '../domain/stock-availability.types.js';
import type { IOverrideSettlement, IOverrideToSettle } from '../domain/stock-count.types.js';
import type { StockChange } from '../domain/stock-ledger.types.js';
import { StockAvailabilityService } from './stock-availability.service.js';

const VARIANT_1 = '00000000-0000-4000-8000-000000000101';
const VARIANT_2 = '00000000-0000-4000-8000-000000000102';
const MENU_1 = '00000000-0000-4000-8000-000000000201';
const STAFF = '00000000-0000-4000-8000-000000000202';
const JAMESON = '00000000-0000-4000-8000-000000000301';
const SYRUP = '00000000-0000-4000-8000-000000000302';
const NOW = new Date('2026-12-11T14:00:00.000Z');

class FakeAvailabilityRepository extends IStockAvailabilityRepository {
  public queryCount = 0;
  public blockedRows: IBlockedVariantIngredient[] = [];
  public variantIds: string[] = [];
  public openOverrides: IStockOverrideRecord[] = [];
  public readonly inserted: INewStockOverride[] = [];

  public async findBlockedIngredients(pairs: readonly VariantMenuPair[]): Promise<IBlockedVariantIngredient[]> {
    this.queryCount += 1;
    const requested = new Set(pairs.map((pair) => pair.variantId));
    return this.blockedRows.filter((row) => requested.has(row.variantId));
  }

  public async findVariantIdsUsing(inventoryItemIds: readonly string[]): Promise<string[]> {
    if (inventoryItemIds.length === 0) return [];
    return this.variantIds;
  }

  public async findUnclearedOverridesForItems(inventoryItemIds: readonly string[]): Promise<IStockOverrideRecord[]> {
    const wanted = new Set(inventoryItemIds);
    return this.openOverrides
      .filter((row) => wanted.has(row.inventoryItemId))
      .sort((a, b) => a.inventoryItemId.localeCompare(b.inventoryItemId) || a.createdAt.getTime() - b.createdAt.getTime());
  }

  public async findOpenOverridesForPairs(): Promise<IInventoryMenuPair[]> {
    return [];
  }

  public async insertOverrides(rows: readonly INewStockOverride[]): Promise<void> {
    this.inserted.push(...rows);
    for (const row of rows) {
      this.openOverrides.push({
        id: `ovr-${row.inventoryItemId}`,
        inventoryItemId: row.inventoryItemId,
        menuItemId: row.menuItemId,
        systemQty: row.systemQty,
        claimedQty: row.claimedQty,
        createdAt: NOW,
      });
    }
  }

  public async clearOpenOverrides(): Promise<void> {}
  public readonly resolutions: OverrideResolution[] = [];
  public readonly reopened: string[] = [];
  public async resolveOpenOverrides(resolution: OverrideResolution): Promise<void> {
    this.resolutions.push(resolution);
  }
  public async reopenOverridesResolvedBy(openId: string): Promise<void> {
    this.reopened.push(openId);
  }
  public toSettle: IOverrideToSettle[] = [];
  public settledItemIds: string[] = [];
  public readonly settled: Array<{ countId: string; settlements: IOverrideSettlement[] }> = [];
  public async findOpenOverridesOfItems(inventoryItemIds: readonly string[]): Promise<IOverrideToSettle[]> {
    this.settledItemIds = [...inventoryItemIds];
    return this.toSettle.filter((row) => inventoryItemIds.includes(row.inventoryItemId));
  }
  public async settleOverridesAtCount(countId: string, settlements: readonly IOverrideSettlement[]): Promise<void> {
    this.settled.push({ countId, settlements: [...settlements] });
  }
}

class FakeLedgerRepository extends IStockLedgerRepository {
  public uses: IRecipeUse[] = [];
  public lockedOrder: string[] = [];
  public items = new Map<string, ILedgerItem>();

  public async recipeUsesFor(variantIds: string[]): Promise<IRecipeUse[]> {
    return this.uses.filter((use) => variantIds.includes(use.variantId));
  }

  public async lockItems(itemIds: string[]): Promise<ILedgerItem[]> {
    this.lockedOrder = [...itemIds];
    return itemIds.flatMap((id) => {
      const found = this.items.get(id);
      return found ? [found] : [];
    });
  }

  public async saveOnHand(): Promise<void> {}
  public async saveAverageCost(): Promise<void> {}
  public async insertEntries(_entries: ILedgerEntry[]): Promise<void> {}
  public async usageRowsFor(): Promise<IUsageRow[]> {
    return [];
  }
  public async answeredLineIds(): Promise<Set<string>> {
    return new Set();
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

describe('StockAvailabilityService (BRIEF-090 P-1, P-4, P-10, P-11)', () => {
  let repo: FakeAvailabilityRepository;
  let ledger: FakeLedgerRepository;
  let service: StockAvailabilityService;

  beforeEach(() => {
    repo = new FakeAvailabilityRepository();
    ledger = new FakeLedgerRepository();
    service = new StockAvailabilityService(repo, ledger);
  });

  it('returns an empty map without querying when given no pairs', async () => {
    const result = await service.blockedFor([]);
    expect(result.size).toBe(0);
    expect(repo.queryCount).toBe(0);
  });

  it('groups blocked ingredients by variant in one query', async () => {
    repo.blockedRows = [
      {
        variantId: VARIANT_1,
        inventoryItemId: JAMESON,
        name: 'Jameson',
        containerName: 'ขวด',
        containerSize: '700.000',
        unit: 'ml',
      },
      {
        variantId: VARIANT_1,
        inventoryItemId: SYRUP,
        name: 'Syrup',
        containerName: null,
        containerSize: null,
        unit: 'ml',
      },
    ];

    const result = await service.blockedFor([
      { variantId: VARIANT_1, menuItemId: MENU_1 },
      { variantId: VARIANT_2, menuItemId: MENU_1 },
    ]);

    expect(repo.queryCount).toBe(1);
    expect(result.get(VARIANT_1)).toHaveLength(2);
    expect(result.get(VARIANT_2)).toBeUndefined();
  });

  it('delegates variantsUsing and invokes the registered change sink', async () => {
    repo.variantIds = [VARIANT_1, VARIANT_2];
    expect(await service.variantsUsing([JAMESON])).toEqual([VARIANT_1, VARIANT_2]);

    const notified: string[] = [];
    const changes: StockChange[] = [];
    service.registerChangeSink({
      itemChanged: (id) => {
        notified.push(id);
      },
      stockChanged: (change) => {
        changes.push(change);
      },
    });
    await service.notifyItemChanged(JAMESON);
    await service.notifyStockChanged({ crossings: [] });
    expect(notified).toEqual([JAMESON]);
    expect(changes).toEqual([{ crossings: [] }]);
  });

  it('passes open resolutions and undo reopenings to the repository (BRIEF-094 P-3, P-4)', async () => {
    await service.resolveOverridesAtOpen({ inventoryItemId: JAMESON, openId: VARIANT_1, unmetMissing: '100.000' });
    await service.reopenOverridesOf(VARIANT_1);
    expect(repo.resolutions).toEqual([{ inventoryItemId: JAMESON, openId: VARIANT_1, unmetMissing: '100.000' }]);
    expect(repo.reopened).toEqual([VARIANT_1]);
  });

  it('locks recipe items in id order and stores claimedQty at DB scale when one ingredient blocks', async () => {
    ledger.uses = [
      { variantId: VARIANT_1, inventoryItemId: SYRUP, quantity: '10.000' },
      { variantId: VARIANT_1, inventoryItemId: JAMESON, quantity: '45.000' },
    ];
    ledger.items.set(JAMESON, {
      id: JAMESON,
      name: 'Jameson',
      category: 'A',
      isActive: true,
      auto86Enabled: true,
      quantityOnHand: '0.000',
      lowStockThreshold: '100.000',
      averageCost: '1.0000',
    });
    ledger.items.set(SYRUP, {
      id: SYRUP,
      name: 'Syrup',
      category: 'B',
      isActive: true,
      auto86Enabled: true,
      quantityOnHand: '50.000',
      lowStockThreshold: null,
      averageCost: null,
    });

    const result = await service.createOverride({
      menuItemId: MENU_1,
      pairs: [{ variantId: VARIANT_1, menuItemId: MENU_1 }],
      staffId: STAFF,
      claimedQty: '700',
    });

    expect(ledger.lockedOrder).toEqual([JAMESON, SYRUP]);
    expect(result.insertedItemIds).toEqual([JAMESON]);
    expect(result.claimedQty).toBe('700.000');
    expect(result.overrides[0]?.claimedQty).toBe('700.000');
  });

  it('rejects claimedQty with 400 VALIDATION_ERROR when two ingredients block and writes nothing', async () => {
    ledger.uses = [
      { variantId: VARIANT_1, inventoryItemId: JAMESON, quantity: '45.000' },
      { variantId: VARIANT_1, inventoryItemId: SYRUP, quantity: '10.000' },
    ];
    ledger.items.set(JAMESON, {
      id: JAMESON,
      name: 'Jameson',
      category: 'A',
      isActive: true,
      auto86Enabled: true,
      quantityOnHand: '0.000',
      lowStockThreshold: null,
      averageCost: null,
    });
    ledger.items.set(SYRUP, {
      id: SYRUP,
      name: 'Syrup',
      category: 'B',
      isActive: true,
      auto86Enabled: true,
      quantityOnHand: '0.000',
      lowStockThreshold: null,
      averageCost: null,
    });

    await expect(
      service.createOverride({
        menuItemId: MENU_1,
        pairs: [{ variantId: VARIANT_1, menuItemId: MENU_1 }],
        staffId: STAFF,
        claimedQty: '700',
      }),
    ).rejects.toThrow(DomainException);
    expect(repo.inserted).toHaveLength(0);
  });

  it('reuses an uncleared claim on the same ingredient created by another menu item (DR-056 / BRIEF-114 P-1)', async () => {
    const MENU_2 = '00000000-0000-4000-8000-000000000209';
    ledger.uses = [{ variantId: VARIANT_2, inventoryItemId: JAMESON, quantity: '45.000' }];
    ledger.items.set(JAMESON, {
      id: JAMESON,
      name: 'Jameson',
      category: 'A',
      isActive: true,
      auto86Enabled: true,
      quantityOnHand: '0.000',
      lowStockThreshold: '100.000',
      averageCost: '1.0000',
    });
    repo.openOverrides = [
      {
        id: 'ovr-existing',
        inventoryItemId: JAMESON,
        menuItemId: MENU_1,
        systemQty: '0.000',
        claimedQty: '700.000',
        createdAt: NOW,
      },
    ];

    const result = await service.createOverride({
      menuItemId: MENU_2,
      pairs: [{ variantId: VARIANT_2, menuItemId: MENU_2 }],
      staffId: STAFF,
      claimedQty: '350',
    });

    expect(repo.inserted).toHaveLength(0);
    expect(result.insertedItemIds).toEqual([]);
    expect(result.overrides).toEqual([
      {
        id: 'ovr-existing',
        inventoryItemId: JAMESON,
        systemQty: '0.000',
        claimedQty: '700.000',
        createdAt: NOW.toISOString(),
      },
    ]);
  });

  it('settles every open claim of the counted items at a count, measured from the claim (BRIEF-096 P-5)', async () => {
    const COUNT = '00000000-0000-4000-8000-000000000401';
    repo.toSettle = [
      { id: 'claim', inventoryItemId: JAMESON, claimedQty: '300.000', systemQty: '0.000' },
      { id: 'no-claim', inventoryItemId: SYRUP, claimedQty: null, systemQty: '0.000' },
    ];

    await service.resolveOverridesAtCount({
      countId: COUNT,
      lines: [
        { inventoryItemId: JAMESON, frozenSystemQty: '-90.000', countedQty: '150.000' },
        { inventoryItemId: SYRUP, frozenSystemQty: '200.000', countedQty: '200.000' },
      ],
    });

    expect(repo.settledItemIds).toEqual([JAMESON, SYRUP]);
    expect(repo.settled).toEqual([
      {
        countId: COUNT,
        settlements: [
          { id: 'claim', status: 'unmet', unmetQty: '60.000' },
          { id: 'no-claim', status: 'met', unmetQty: null },
        ],
      },
    ]);
  });
});
