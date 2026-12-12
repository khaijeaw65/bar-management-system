import { AsyncLocalStorage } from 'node:async_hooks';
import type { CreateInventoryItem, InventoryItemListQuery, UpdateInventoryItem } from '@bar/contracts';
import type { PermissionCode } from '@bar/contracts';
import { ClsService, type ClsStore } from 'nestjs-cls';
import { Clock } from '../../../common/clock.js';
import { PermissionResolver } from '../../iam/application/permission-resolver.service.js';
import { IStockItemRepository } from '../domain/ports/stock-item.repository.port.js';
import { StockItemNameTakenError } from '../domain/stock-item.errors.js';
import type { IOpeningTransaction, ISinceOpen, IStockItem, IStockItemFields, IStockOpening } from '../domain/stock-item.types.js';
import { stockStatusOf } from '../domain/stock-status.js';
import type { StockAvailabilityService } from './stock-availability.service.js';
import { StockItemService } from './stock-item.service.js';

// The transaction itself is covered by the e2e suite; here the decorator only has to call through.
vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => () => undefined,
}));

const OWNER = '33333333-3333-4333-8333-333333333333';
const UNKNOWN = '99999999-9999-4999-8999-999999999999';

const form: UpdateInventoryItem = {
  name: 'Bulleit Bourbon',
  category: 'A',
  unit: 'ml',
  containerName: 'ขวด',
  containerSize: '700',
  lowStockThreshold: '1400',
  auto86Enabled: true,
  purchaseUnit: null,
  unitsPerPurchase: null,
};

/** In-memory port: the active-name rule mirrors uq_inventory_item_name_active. */
class FakeStockItemRepository extends IStockItemRepository {
  public readonly items = new Map<string, IStockItem>();
  public readonly openings: IOpeningTransaction[] = [];
  public readonly recipeItemIds = new Set<string>();
  private nextId = 1;

  public async insert(fields: IStockItemFields, opening: IStockOpening | null): Promise<IStockItem> {
    this.verifyNameFree(fields.name, null);
    const id = `00000000-0000-4000-8000-${String(this.nextId++).padStart(12, '0')}`;
    const at = new Date('2026-12-11T05:00:00.000Z');
    const item = this.withStatus({
      ...fields,
      id,
      quantityOnHand: opening ? opening.quantity : '0',
      averageCost: opening ? opening.unitCost : null,
      isActive: true,
      status: null,
      createdAt: at,
      updatedAt: at,
    });
    this.items.set(id, item);
    return item;
  }

  public async insertOpeningTransaction(input: IOpeningTransaction): Promise<void> {
    this.openings.push(input);
  }

  public async lockById(id: string): Promise<IStockItem | null> {
    return this.items.get(id) ?? null;
  }

  public async update(id: string, fields: IStockItemFields): Promise<IStockItem> {
    this.verifyNameFree(fields.name, id);
    const updated = this.withStatus({ ...this.existing(id), ...fields, updatedAt: new Date('2026-12-11T06:00:00.000Z') });
    this.items.set(id, updated);
    return updated;
  }

  public async archive(id: string): Promise<IStockItem> {
    const archived = { ...this.existing(id), isActive: false };
    this.items.set(id, archived);
    return archived;
  }

  public async saveDefaultSupplier(): Promise<void> {}

  public async isUsedInRecipe(id: string): Promise<boolean> {
    return this.recipeItemIds.has(id);
  }

  public async list(query: InventoryItemListQuery): Promise<IStockItem[]> {
    return [...this.items.values()].filter((item) => item.isActive && (!query.category || item.category === query.category));
  }

  public readonly opens = new Map<string, ISinceOpen>();

  public async sinceOpenFor(itemIds: string[]): Promise<Map<string, ISinceOpen>> {
    return new Map([...this.opens].filter(([id]) => itemIds.includes(id)));
  }

  private existing(id: string): IStockItem {
    const item = this.items.get(id);
    if (!item) throw new Error(`no item ${id}`);
    return item;
  }

  private verifyNameFree(name: string, exceptId: string | null): void {
    const key = name.trim().toLowerCase();
    const clash = [...this.items.values()].some(
      (item) => item.isActive && item.id !== exceptId && item.name.trim().toLowerCase() === key,
    );
    if (clash) throw new StockItemNameTakenError();
  }

  private withStatus(item: IStockItem): IStockItem {
    return { ...item, status: stockStatusOf(item) };
  }
}

const NOW = new Date('2026-12-12T10:00:00.000Z');

class FixedClock extends Clock {
  public now(): Date {
    return NOW;
  }
}

function setup(held: PermissionCode[] = ['inventory:manage']): {
  repository: FakeStockItemRepository;
  service: StockItemService;
  cls: ClsService<ClsStore>;
  notified: string[];
  resolved: Array<[string, Date]>;
} {
  const repository = new FakeStockItemRepository();
  const cls = new ClsService(new AsyncLocalStorage<ClsStore>());
  const notified: string[] = [];
  const stockAvailability = {
    notifyItemChanged: vi.fn(async (id: string) => {
      notified.push(id);
    }),
  } as unknown as StockAvailabilityService;
  const resolved: Array<[string, Date]> = [];
  const resolver: PermissionResolver = Object.assign(Object.create(PermissionResolver.prototype), {
    effectiveFor: vi.fn(async (staffId: string, at: Date) => {
      resolved.push([staffId, at]);
      return new Set(held);
    }),
  });
  const service = new StockItemService(repository, cls, stockAvailability, resolver, new FixedClock());
  return { repository, service, cls, notified, resolved };
}

function create(input: Partial<CreateInventoryItem> = {}): CreateInventoryItem {
  return { ...form, ...input };
}

describe('StockItemService.create', () => {
  it('stores the opening stock and one opening row stamped with the caller (P-1, P-11)', async () => {
    const { repository, service, cls } = setup();
    const item = await cls.run(async () => {
      cls.set('userId', OWNER);
      return await service.create(create({ openingQty: '2800', openingUnitCost: '1.2857' }));
    });
    expect(item).toMatchObject({ quantityOnHand: '2800', averageCost: '1.2857', status: 'ok' });
    expect(repository.openings).toEqual([
      { inventoryItemId: item.id, quantity: '2800', unitCost: '1.2857', actorId: OWNER },
    ]);
  });

  it('writes no opening row when opening stock is omitted or 0', async () => {
    const { repository, service } = setup();
    const empty = await service.create(create());
    await service.create(create({ name: 'Jim Beam', openingQty: '0', openingUnitCost: null }));
    expect(empty).toMatchObject({ quantityOnHand: '0', averageCost: null, status: 'out' });
    expect(repository.openings).toEqual([]);
  });

  it('refuses opening stock without a cost', async () => {
    const { repository, service } = setup();
    await expect(service.create(create({ openingQty: '10' }))).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(repository.items.size).toBe(0);
  });

  it('turns an active-name clash into 409 INVENTORY_ITEM_NAME_TAKEN', async () => {
    const { service } = setup();
    await service.create(create());
    await expect(service.create(create({ name: ' bulleit bourbon ' }))).rejects.toMatchObject({
      code: 'INVENTORY_ITEM_NAME_TAKEN',
      status: 409,
    });
  });
});

describe('StockItemService.update', () => {
  it('saves the whole form and keeps stock and cost', async () => {
    const { service } = setup();
    const item = await service.create(create({ openingQty: '2800', openingUnitCost: '1.2857' }));
    const updated = await service.update(item.id, { ...form, name: 'Bulleit Rye', lowStockThreshold: '2800' });
    expect(updated).toMatchObject({ name: 'Bulleit Rye', quantityOnHand: '2800', averageCost: '1.2857', status: 'low' });
  });

  it('answers 404 for an unknown id and 409 for an archived item', async () => {
    const { service } = setup();
    const item = await service.create(create());
    await service.archive(item.id);
    await expect(service.update(UNKNOWN, form)).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
    await expect(service.update(item.id, form)).rejects.toMatchObject({ code: 'INVENTORY_ITEM_ARCHIVED', status: 409 });
  });

  it('locks the unit while a recipe uses the item; the same unit still saves', async () => {
    const { repository, service } = setup();
    const item = await service.create(create());
    repository.recipeItemIds.add(item.id);
    await expect(service.update(item.id, { ...form, unit: 'piece' })).rejects.toMatchObject({
      code: 'INVENTORY_UNIT_IN_USE',
      status: 409,
    });
    await expect(service.update(item.id, { ...form, containerSize: '750' })).resolves.toMatchObject({ containerSize: '750' });
  });

  it('changes the unit freely when no recipe uses the item', async () => {
    const { service } = setup();
    const item = await service.create(create());
    await expect(service.update(item.id, { ...form, unit: 'piece' })).resolves.toMatchObject({ unit: 'piece' });
  });

  it('turns a rename onto an active name into 409', async () => {
    const { service } = setup();
    await service.create(create({ name: 'Jameson' }));
    const other = await service.create(create({ name: 'Chivas' }));
    await expect(service.update(other.id, { ...form, name: 'JAMESON' })).rejects.toMatchObject({
      code: 'INVENTORY_ITEM_NAME_TAKEN',
    });
  });
});

describe('StockItemService.archive', () => {
  it('archives once, answers the same item again, and frees the name', async () => {
    const { service } = setup();
    const item = await service.create(create());
    const first = await service.archive(item.id);
    const again = await service.archive(item.id);
    expect(first).toMatchObject({ id: item.id, isActive: false });
    expect(again).toEqual(first);
    expect((await service.listFor(OWNER, {})).items).toEqual([]);
    await expect(service.create(create())).resolves.toMatchObject({ isActive: true });
  });

  it('answers 404 for an unknown id', async () => {
    const { service } = setup();
    await expect(service.archive(UNKNOWN)).rejects.toMatchObject({ code: 'NOT_FOUND', status: 404 });
  });

  it('notifies availability sink only when auto86-tracked state changes at <= 0 (BRIEF-090 P-16)', async () => {
    const { service, notified } = setup();
    const zeroItem = await service.create(create({ name: 'Zero Whisky' }));
    await service.update(zeroItem.id, { ...form, name: 'Zero Whisky', auto86Enabled: false });
    expect(notified).toEqual([zeroItem.id]);

    notified.length = 0;
    const positiveItem = await service.create(create({ name: 'Full Whisky', openingQty: '45', openingUnitCost: '1.0000' }));
    await service.update(positiveItem.id, { ...form, name: 'Full Whisky', auto86Enabled: false });
    expect(notified).toEqual([]);

    notified.length = 0;
    const archivedZero = await service.create(create({ name: 'Archive Whisky' }));
    await service.archive(archivedZero.id);
    expect(notified).toEqual([archivedZero.id]);
  });
});

describe('StockItemService.listFor (BRIEF-102 P-2, P-3)', () => {
  it('shows cost to a holder of inventory:manage, asking the resolver for the caller now', async () => {
    const { service, resolved } = setup(['inventory:manage', 'inventory:open_container']);
    await service.create(create());

    const list = await service.listFor(OWNER, {});

    expect(list.showCost).toBe(true);
    expect(resolved).toEqual([[OWNER, NOW]]);
  });

  it('hides cost from bar staff holding only inventory:open_container', async () => {
    const { service } = setup(['inventory:open_container']);
    await service.create(create());

    expect((await service.listFor(OWNER, {})).showCost).toBe(false);
  });

  it('puts each item\'s open container on it, null where there is none', async () => {
    const { service, repository } = setup();
    const opened = await service.create(create());
    const never = await service.create(create({ name: 'Never opened' }));
    repository.opens.set(opened.id, { used: '100.000', size: '700.000' });

    const { items } = await service.listFor(OWNER, {});

    expect(items.map((item) => [item.id, item.sinceOpen])).toEqual([
      [opened.id, { used: '100.000', size: '700.000' }],
      [never.id, null],
    ]);
  });
});
