import { DomainException } from '../../../common/domain-exception.js';
import { IRecipeRepository, type IRecipe, type IRecipeItemState, type IRecipeLine } from '../domain/ports/recipe.repository.port.js';
import { RecipeVariantNotFoundError } from '../domain/recipe.errors.js';
import { RecipeService } from './recipe.service.js';

// The transaction itself is covered by the e2e suite; here the decorator only has to call through.
vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => () => undefined,
}));

const VARIANT = '11111111-1111-4111-8111-111111111111';
const JAMESON = '22222222-2222-4222-8222-222222222222';
const SYRUP = '33333333-3333-4333-8333-333333333333';
const UNKNOWN_ITEM = '99999999-9999-4999-8999-999999999999';

/** In-memory port that records the call order, so the P-4 lock order is visible. */
class FakeRecipeRepository extends IRecipeRepository {
  public readonly calls: string[] = [];
  public readonly items = new Map<string, IRecipeItemState>();
  public lines: IRecipeLine[] = [];
  public knownVariant = true;

  public async lockVariant(variantId: string): Promise<void> {
    this.calls.push(`lock ${variantId}`);
  }

  public async currentItemIds(): Promise<string[]> {
    this.calls.push('current');
    return this.lines.map((line) => line.inventoryItemId);
  }

  public async shareItems(itemIds: string[]): Promise<IRecipeItemState[]> {
    this.calls.push('share');
    return itemIds.flatMap((id) => {
      const item = this.items.get(id);
      return item ? [item] : [];
    });
  }

  public async replaceLines(_variantId: string, lines: IRecipeLine[]): Promise<void> {
    this.calls.push('replace');
    if (!this.knownVariant && lines.length > 0) throw new RecipeVariantNotFoundError();
    this.lines = lines;
  }

  public async findRecipe(variantId: string): Promise<IRecipe> {
    this.calls.push('find');
    return { variantId, lines: this.lines };
  }
}

describe('RecipeService.replace (P-4)', () => {
  let repository: FakeRecipeRepository;
  let service: RecipeService;

  beforeEach(() => {
    repository = new FakeRecipeRepository();
    repository.items.set(JAMESON, { id: JAMESON, isActive: true });
    repository.items.set(SYRUP, { id: SYRUP, isActive: false });
    service = new RecipeService(repository);
  });

  it('locks the variant, shares the items, then replaces and re-reads', async () => {
    const recipe = await service.replace(VARIANT, { lines: [{ inventoryItemId: JAMESON, quantity: '45' }] });
    expect(recipe).toEqual({ variantId: VARIANT, lines: [{ inventoryItemId: JAMESON, quantity: '45' }] });
    expect(repository.calls).toEqual([`lock ${VARIANT}`, 'current', 'share', 'replace', 'find']);
  });

  it('an empty list reads no item and clears the recipe', async () => {
    repository.lines = [{ inventoryItemId: JAMESON, quantity: '45.000' }];
    expect(await service.replace(VARIANT, { lines: [] })).toEqual({ variantId: VARIANT, lines: [] });
    expect(repository.calls).not.toContain('share');
  });

  it('an unknown stock item → 404 and nothing written', async () => {
    await expect(service.replace(VARIANT, { lines: [{ inventoryItemId: UNKNOWN_ITEM, quantity: '1' }] })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(repository.calls).not.toContain('replace');
  });

  it('adding an archived item → 409 INVENTORY_ITEM_ARCHIVED', async () => {
    await expect(service.replace(VARIANT, { lines: [{ inventoryItemId: SYRUP, quantity: '10' }] })).rejects.toMatchObject({
      code: 'INVENTORY_ITEM_ARCHIVED',
    });
    expect(repository.calls).not.toContain('replace');
  });

  it('an archived item already in the recipe keeps its line', async () => {
    repository.lines = [{ inventoryItemId: SYRUP, quantity: '10.000' }];
    const lines = [
      { inventoryItemId: SYRUP, quantity: '10' },
      { inventoryItemId: JAMESON, quantity: '45' },
    ];
    expect((await service.replace(VARIANT, { lines })).lines).toEqual(lines);
  });

  it('an unknown variant → 404 ไม่พบเมนู, mapped outside the transaction', async () => {
    repository.knownVariant = false;
    const failure = service.replace(VARIANT, { lines: [{ inventoryItemId: JAMESON, quantity: '45' }] });
    await expect(failure).rejects.toBeInstanceOf(DomainException);
    await expect(failure).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'ไม่พบเมนู' });
  });

  it('an unknown variant with no lines writes nothing and answers empty', async () => {
    repository.knownVariant = false;
    expect(await service.replace(VARIANT, { lines: [] })).toEqual({ variantId: VARIANT, lines: [] });
  });
});
