import { IRecipeRepository, type IRecipe, type IRecipeItemState, type IVariantRecipeLineRow } from '../../inventory/domain/ports/recipe.repository.port.js';
import { RecipeService } from '../../inventory/application/recipe.service.js';
import { MenuCatalogRepository } from '../domain/menu-catalog.repository.js';
import type { MenuCategoryRecord, MenuItemRecord, MenuVariantRecord } from '../domain/menu.types.js';
import { MenuRecipeQuery } from './menu-recipe.query.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => () => undefined,
}));

const ITEM = '11111111-1111-4111-8111-111111111111';
const PLAIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const DOUBLE = '22222222-2222-4222-8222-222222222222';
const TRIAL = '33333333-3333-4333-8333-333333333333';
const GIN = '44444444-4444-4444-8444-444444444444';

function variant(id: string, isAvailable: boolean): MenuVariantRecord {
  return { id, name: id.slice(0, 4), price: '240.00', isAvailable, modifierGroups: [] };
}

function record(variants: MenuVariantRecord[]): MenuItemRecord {
  return {
    id: ITEM,
    categoryId: ITEM,
    categoryActive: true,
    name: 'เนโกรนี',
    description: null,
    imageKey: null,
    basePrice: '240.00',
    itemType: 'simple',
    kitchenTag: 'bar',
    isAvailable: true,
    isPromo: false,
    sortOrder: 0,
    updatedAt: new Date('2026-12-11T00:00:00.000Z'),
    windows: [],
    variants,
  };
}

/** Only findItem is read by the query. */
class FakeCatalog extends MenuCatalogRepository {
  public constructor(private readonly item: MenuItemRecord | null) {
    super();
  }

  public async findItem(): Promise<MenuItemRecord | null> {
    return this.item;
  }

  public async listCategories(): Promise<MenuCategoryRecord[]> {
    throw new Error('not used');
  }

  public async listItems(): Promise<MenuItemRecord[]> {
    throw new Error('not used');
  }

  public async findVariants(): Promise<MenuItemRecord[]> {
    throw new Error('not used');
  }

  public async shareItems(): Promise<ReadonlyMap<string, boolean>> {
    throw new Error('not used');
  }

  public async lockItem(): Promise<MenuItemRecord | null> {
    throw new Error('not used');
  }

  public async saveAvailability(): Promise<Date> {
    throw new Error('not used');
  }
}

/** Records which variant ids the detail read was asked for. */
class FakeRecipes extends IRecipeRepository {
  public asked: string[] = [];

  public async findLineDetails(variantIds: readonly string[]): Promise<IVariantRecipeLineRow[]> {
    this.asked = [...variantIds];
    const gin: IVariantRecipeLineRow = {
      variantId: PLAIN,
      inventoryItemId: GIN,
      name: 'Gin',
      category: 'A',
      unit: 'ml',
      containerName: 'ขวด',
      containerSize: '700.000',
      quantity: '30.000',
      isActive: true,
    };
    return variantIds.includes(PLAIN) ? [gin] : [];
  }

  public async lockVariant(): Promise<void> {
    throw new Error('not used');
  }

  public async currentItemIds(): Promise<string[]> {
    throw new Error('not used');
  }

  public async shareItems(): Promise<IRecipeItemState[]> {
    throw new Error('not used');
  }

  public async replaceLines(): Promise<void> {
    throw new Error('not used');
  }

  public async findRecipe(): Promise<IRecipe> {
    throw new Error('not used');
  }
}

describe('MenuRecipeQuery (BRIEF-099 P-1, P-2)', () => {
  it('reads only the active variants, sorted by id, each with its lines', async () => {
    const recipes = new FakeRecipes();
    const item = record([variant(PLAIN, true), variant(TRIAL, false), variant(DOUBLE, true)]);
    const result = await new MenuRecipeQuery(new FakeCatalog(item), new RecipeService(recipes)).findByMenuItem(ITEM);

    expect(recipes.asked).toEqual([DOUBLE, PLAIN]);
    expect(result.menuItemId).toBe(ITEM);
    expect(result.variants.map((entry) => entry.variantId)).toEqual([DOUBLE, PLAIN]);
    expect(result.variants[0]?.lines).toEqual([]);
    expect(result.variants[1]?.lines.map((line) => line.name)).toEqual(['Gin']);
  });

  it('an unknown menu item → 404 NOT_FOUND ไม่พบเมนู, no recipe read', async () => {
    const recipes = new FakeRecipes();
    const query = new MenuRecipeQuery(new FakeCatalog(null), new RecipeService(recipes));

    await expect(query.findByMenuItem(ITEM)).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'ไม่พบเมนู' });
    expect(recipes.asked).toEqual([]);
  });
});
