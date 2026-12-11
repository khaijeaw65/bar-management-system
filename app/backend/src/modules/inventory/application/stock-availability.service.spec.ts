import {
  IStockAvailabilityRepository,
  type IBlockedVariantIngredient,
  type IInventoryMenuPair,
  type INewStockOverride,
  type IStockOverrideRecord,
} from '../domain/ports/stock-availability.repository.port.js';
import type { VariantMenuPair } from '../domain/stock-availability.types.js';
import { StockAvailabilityService } from './stock-availability.service.js';

const VARIANT_1 = '00000000-0000-4000-8000-000000000101';
const VARIANT_2 = '00000000-0000-4000-8000-000000000102';
const MENU_1 = '00000000-0000-4000-8000-000000000201';
const JAMESON = '00000000-0000-4000-8000-000000000301';
const SYRUP = '00000000-0000-4000-8000-000000000302';

class FakeAvailabilityRepository extends IStockAvailabilityRepository {
  public queryCount = 0;
  public blockedRows: IBlockedVariantIngredient[] = [];
  public variantIds: string[] = [];

  public async findBlockedIngredients(pairs: readonly VariantMenuPair[]): Promise<IBlockedVariantIngredient[]> {
    this.queryCount += 1;
    const requested = new Set(pairs.map((pair) => pair.variantId));
    return this.blockedRows.filter((row) => requested.has(row.variantId));
  }

  public async findVariantIdsUsing(inventoryItemIds: readonly string[]): Promise<string[]> {
    if (inventoryItemIds.length === 0) return [];
    return this.variantIds;
  }

  public async findOpenOverridesForMenuItem(): Promise<IStockOverrideRecord[]> {
    return [];
  }

  public async findOpenOverridesForPairs(): Promise<IInventoryMenuPair[]> {
    return [];
  }

  public async insertOverrides(_rows: readonly INewStockOverride[]): Promise<void> {}

  public async clearOpenOverrides(): Promise<void> {}
}

describe('StockAvailabilityService (BRIEF-090 P-1, P-4)', () => {
  let repo: FakeAvailabilityRepository;
  let service: StockAvailabilityService;

  beforeEach(() => {
    repo = new FakeAvailabilityRepository();
    service = new StockAvailabilityService(repo);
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
    expect(result.get(VARIANT_1)).toEqual([
      {
        inventoryItemId: JAMESON,
        name: 'Jameson',
        containerName: 'ขวด',
        containerSize: '700.000',
        unit: 'ml',
      },
      {
        inventoryItemId: SYRUP,
        name: 'Syrup',
        containerName: null,
        containerSize: null,
        unit: 'ml',
      },
    ]);
    expect(result.get(VARIANT_2)).toBeUndefined();
  });

  it('delegates variantsUsing and invokes the registered change sink', async () => {
    repo.variantIds = [VARIANT_1, VARIANT_2];
    expect(await service.variantsUsing([JAMESON])).toEqual([VARIANT_1, VARIANT_2]);

    const notified: string[] = [];
    service.registerChangeSink((id) => {
      notified.push(id);
    });
    await service.notifyItemChanged(JAMESON);
    expect(notified).toEqual([JAMESON]);
  });
});
