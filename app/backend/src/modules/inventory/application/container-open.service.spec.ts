import { DomainException } from '../../../common/domain-exception.js';
import { ContainerOpenKeyTakenError } from '../domain/container-open.errors.js';
import type { IContainerOpen, ILossMeasure, INewContainerOpen, IOpenInterval } from '../domain/container-open.types.js';
import { IContainerOpenRepository } from '../domain/ports/container-open.repository.port.js';
import { IStockItemRepository } from '../domain/ports/stock-item.repository.port.js';
import { IStockLossRepository } from '../domain/ports/stock-loss.repository.port.js';
import type { OverrideResolution } from '../domain/stock-availability.types.js';
import type { IStockItem } from '../domain/stock-item.types.js';
import type { StockChange } from '../domain/stock-ledger.types.js';
import type { ILedgerEntry } from '../domain/ports/stock-ledger.repository.port.js';
import type { IVenueLossRules } from '../domain/stock-loss.types.js';
import { ContainerOpenService } from './container-open.service.js';
import type { StockAvailabilityService } from './stock-availability.service.js';
import type { StockDeductionService } from './stock-deduction.service.js';

// The transaction itself is covered by the e2e suite; here the decorator only has to call through.
vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => () => undefined,
}));

const ITEM = '00000000-0000-4000-8000-000000000001';
const OTHER_ITEM = '00000000-0000-4000-8000-000000000002';
const STAFF = '00000000-0000-4000-8000-000000000003';
const KEY = '00000000-0000-4000-8000-000000000004';
const T0 = new Date('2026-12-11T10:00:00.000Z');

function jameson(fields: Partial<IStockItem> = {}): IStockItem {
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
    quantityOnHand: '1500.000',
    averageCost: '1.0000',
    isActive: true,
    status: 'ok',
    createdAt: T0,
    updatedAt: T0,
    ...fields,
  };
}

class FakeItems extends IStockItemRepository {
  public item: IStockItem | null = jameson();
  public insert = vi.fn();
  public insertOpeningTransaction = vi.fn();
  public update = vi.fn();
  public archive = vi.fn();
  public saveDefaultSupplier = vi.fn();
  public isUsedInRecipe = vi.fn();
  public list = vi.fn();
  public sinceOpenFor = vi.fn();
  public async lockById(): Promise<IStockItem | null> {
    return this.item;
  }
}

class FakeOpens extends IContainerOpenRepository {
  public rows: IContainerOpen[] = [];
  public intervalDelta = '-600.000';
  public clashOnInsert = false;

  public async findByClientKey(clientKey: string): Promise<IContainerOpen | null> {
    return this.rows.find((row) => row.clientKey === clientKey) ?? null;
  }
  public async findById(id: string): Promise<IContainerOpen | null> {
    return this.rows.find((row) => row.id === id) ?? null;
  }
  public async lockById(id: string): Promise<IContainerOpen | null> {
    return await this.findById(id);
  }
  public async findLatestActive(inventoryItemId: string): Promise<IContainerOpen | null> {
    return this.rows.filter((row) => row.inventoryItemId === inventoryItemId && !row.undoneAt).at(-1) ?? null;
  }
  public async findActiveBefore(open: IContainerOpen): Promise<IContainerOpen | null> {
    const index = this.rows.findIndex((row) => row.id === open.id);
    return this.rows.slice(0, index).filter((row) => !row.undoneAt).at(-1) ?? null;
  }
  public async insert(open: INewContainerOpen): Promise<IContainerOpen> {
    if (this.clashOnInsert) {
      this.rows.push(this.build({ ...open, inventoryItemId: OTHER_ITEM }, 'raced'));
      throw new ContainerOpenKeyTakenError(open.clientKey);
    }
    const row = this.build(open, `open-${this.rows.length + 1}`);
    this.rows.push(row);
    return row;
  }
  public async saveMeasure(id: string, measure: ILossMeasure): Promise<IContainerOpen> {
    const row = this.mustFind(id);
    row.usedSincePrevious = measure.used;
    row.missing = measure.missing;
    row.missingPct = measure.pct;
    row.overThreshold = measure.overThreshold;
    row.soldBeyond = measure.soldBeyond;
    return row;
  }
  public async sumIntervalDelta(_interval: IOpenInterval): Promise<string> {
    return this.intervalDelta;
  }
  public countNet = '0.000';
  public async sumIntervalCountDelta(_interval: IOpenInterval): Promise<string> {
    return this.countNet;
  }
  public secondsSinceOpened = vi.fn();
  public markUndone = vi.fn();

  private mustFind(id: string): IContainerOpen {
    const row = this.rows.find((candidate) => candidate.id === id);
    if (!row) throw new Error(`no row ${id}`);
    return row;
  }

  private build(open: INewContainerOpen, id: string): IContainerOpen {
    return {
      id,
      inventoryItemId: open.inventoryItemId,
      openedBy: open.openedBy,
      openedAt: T0,
      clientKey: open.clientKey,
      containerSizeSnapshot: open.containerSizeSnapshot,
      usedSincePrevious: null,
      missing: null,
      missingPct: null,
      overThreshold: false,
      soldBeyond: false,
      undoneAt: null,
    };
  }
}

class FakeLoss extends IStockLossRepository {
  public rules: IVenueLossRules | null = { lossThresholdPct: '10.00', businessDayCutoff: '06:00:00' };
  public async readVenueRules(): Promise<IVenueLossRules | null> {
    return this.rules;
  }
  public listLoss = vi.fn();
  public findLossItem = vi.fn();
  public listItemOpens = vi.fn();
  public listExplanations = vi.fn();
  public listResolvedOverrides = vi.fn();
  public listCountResolvedOverrides = vi.fn();
  public sumExplained = vi.fn();
  public insertExplanation = vi.fn();
}

describe('ContainerOpenService (BRIEF-094 P-1 … P-3)', () => {
  let items: FakeItems;
  let opens: FakeOpens;
  let loss: FakeLoss;
  let moves: ILedgerEntry[][];
  let resolutions: OverrideResolution[];
  let published: StockChange[];
  let service: ContainerOpenService;
  const crossing = { inventoryItemId: ITEM, name: 'Jameson', before: '1500.000', after: '1400.000', lowStockThreshold: null, auto86Tracked: true, lowTracked: true };

  beforeEach(() => {
    items = new FakeItems();
    opens = new FakeOpens();
    loss = new FakeLoss();
    moves = [];
    resolutions = [];
    published = [];
    const deduction = {
      applyStockMoves: async (entries: ILedgerEntry[]): Promise<StockChange> => {
        moves.push(entries);
        return { crossings: [crossing] };
      },
    } as Pick<StockDeductionService, 'applyStockMoves'>;
    const availability = {
      resolveOverridesAtOpen: async (resolution: OverrideResolution) => {
        resolutions.push(resolution);
      },
      notifyStockChanged: async (change: StockChange) => {
        published.push(change);
      },
    } as Pick<StockAvailabilityService, 'resolveOverridesAtOpen' | 'notifyStockChanged'>;
    service = new ContainerOpenService(
      items,
      opens,
      loss,
      deduction as StockDeductionService,
      availability as StockAvailabilityService,
    );
  });

  it('a first open stores the item size, measures nothing and moves no stock', async () => {
    const result = await service.open({ inventoryItemId: ITEM, clientKey: KEY, staffId: STAFF });

    expect(result).toEqual({ id: 'open-1', openedAt: T0, previous: null });
    expect(opens.rows[0]).toMatchObject({ containerSizeSnapshot: '700.000', openedBy: STAFF, usedSincePrevious: null });
    expect(moves).toEqual([]);
    expect(resolutions).toEqual([]);
    expect(published).toEqual([{ crossings: [] }]);
  });

  it('measures the previous container, writes one negative loss row and resolves overrides as unmet', async () => {
    await service.open({ inventoryItemId: ITEM, clientKey: 'k1', staffId: STAFF });
    const result = await service.open({ inventoryItemId: ITEM, clientKey: 'k2', staffId: STAFF });

    expect(result.previous).toEqual({
      used: '600.000',
      size: '700.000',
      missing: '100.000',
      pct: '14.29',
      overThreshold: true,
      soldBeyond: false,
    });
    expect(moves).toEqual([
      [
        {
          inventoryItemId: ITEM,
          txType: 'loss',
          deltaQuantity: '-100.000',
          unitCostSnapshot: '1.0000',
          reason: null,
          notes: null,
          referenceType: 'container_open',
          referenceId: 'open-2',
          createdBy: STAFF,
        },
      ],
    ]);
    expect(resolutions).toEqual([{ inventoryItemId: ITEM, openId: 'open-2', unmetMissing: '100.000' }]);
    expect(published.at(-1)).toEqual({ crossings: [crossing] });
  });

  it('writes off only what a count in the interval did not already take; the numbers stay as measured (BRIEF-096 P-8)', async () => {
    await service.open({ inventoryItemId: ITEM, clientKey: 'k1', staffId: STAFF });
    opens.countNet = '-60.000';
    const result = await service.open({ inventoryItemId: ITEM, clientKey: 'k2', staffId: STAFF });

    expect(result.previous).toMatchObject({ missing: '100.000', pct: '14.29' });
    expect(moves.map((entries) => entries.map((entry) => entry.deltaQuantity))).toEqual([['-40.000']]);
    expect(resolutions).toEqual([{ inventoryItemId: ITEM, openId: 'open-2', unmetMissing: '100.000' }]);
  });

  it('a count that raised stock never adds to the write-off, and one that covered it all leaves no loss row', async () => {
    await service.open({ inventoryItemId: ITEM, clientKey: 'k1', staffId: STAFF });
    opens.countNet = '30.000';
    await service.open({ inventoryItemId: ITEM, clientKey: 'k2', staffId: STAFF });
    opens.countNet = '-150.000';
    await service.open({ inventoryItemId: ITEM, clientKey: 'k3', staffId: STAFF });

    expect(moves.map((entries) => entries.map((entry) => entry.deltaQuantity))).toEqual([['-100.000']]);
  });

  it('resolves overrides as met within the threshold and writes no loss row when sold beyond', async () => {
    await service.open({ inventoryItemId: ITEM, clientKey: 'k1', staffId: STAFF });
    opens.intervalDelta = '-900.000';
    const result = await service.open({ inventoryItemId: ITEM, clientKey: 'k2', staffId: STAFF });

    expect(result.previous).toMatchObject({ missing: '0.000', soldBeyond: true, overThreshold: false });
    expect(moves).toEqual([]);
    expect(resolutions).toEqual([{ inventoryItemId: ITEM, openId: 'open-2', unmetMissing: null }]);
  });

  it('replays the stored result for the same key on the same item, even after archiving, and moves nothing', async () => {
    await service.open({ inventoryItemId: ITEM, clientKey: 'k1', staffId: STAFF });
    const first = await service.open({ inventoryItemId: ITEM, clientKey: 'k2', staffId: STAFF });
    items.item = jameson({ isActive: false });

    const again = await service.open({ inventoryItemId: ITEM, clientKey: 'k2', staffId: STAFF });

    expect(again).toEqual(first);
    expect(moves).toHaveLength(1);
    expect(opens.rows).toHaveLength(2);
  });

  it('refuses a key already used on another item with 409 IDEMPOTENCY_KEY_REUSED', async () => {
    await service.open({ inventoryItemId: ITEM, clientKey: KEY, staffId: STAFF });
    items.item = jameson({ id: OTHER_ITEM });

    await expect(service.open({ inventoryItemId: OTHER_ITEM, clientKey: KEY, staffId: STAFF })).rejects.toMatchObject({
      code: 'IDEMPOTENCY_KEY_REUSED',
    });
  });

  it('maps a raced client key (23505) to the stored open of the other item → 409, after the failed transaction', async () => {
    opens.clashOnInsert = true;
    await expect(service.open({ inventoryItemId: ITEM, clientKey: KEY, staffId: STAFF })).rejects.toMatchObject({
      code: 'IDEMPOTENCY_KEY_REUSED',
    });
    expect(published).toEqual([]);
  });

  it.each([
    ['unknown', null, 'NOT_FOUND'],
    ['archived', jameson({ isActive: false }), 'INVENTORY_ITEM_ARCHIVED'],
    ['category C', jameson({ category: 'C' }), 'VALIDATION_ERROR'],
    ['no container', jameson({ containerName: null, containerSize: null }), 'VALIDATION_ERROR'],
  ])('refuses an %s item', async (_label, item, code) => {
    items.item = item;
    const failure = service.open({ inventoryItemId: ITEM, clientKey: KEY, staffId: STAFF });
    await expect(failure).rejects.toBeInstanceOf(DomainException);
    await expect(failure).rejects.toMatchObject({ code });
    expect(opens.rows).toEqual([]);
  });
});
