import { DomainException } from '../../../common/domain-exception.js';
import { IStockCountRepository } from '../domain/ports/stock-count.repository.port.js';
import {
  IStockLedgerRepository,
  type ILedgerEntry,
  type ILedgerItem,
  type ILedgerRow,
  type IRecipeUse,
  type IUsageRow,
} from '../domain/ports/stock-ledger.repository.port.js';
import type {
  ICountLedgerRow,
  ICountLineInput,
  ICountResolution,
  ICountedLine,
  IDraftLine,
  IFrozenQty,
  IStockCount,
  IVarianceLine,
} from '../domain/stock-count.types.js';
import type { StockChange } from '../domain/stock-ledger.types.js';
import type { StaffNamesService } from './staff-names.service.js';
import type { StockAvailabilityService } from './stock-availability.service.js';
import { StockCountService } from './stock-count.service.js';
import type { StockDeductionService } from './stock-deduction.service.js';

// The transaction itself is covered by the e2e suite; here the decorator only has to call through.
vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => () => undefined,
}));

const JAMESON = '00000000-0000-4000-8000-000000000001';
const GIN = '00000000-0000-4000-8000-000000000002';
const MANAGER = '00000000-0000-4000-8000-000000000003';
const T0 = new Date('2026-12-11T10:00:00.000Z');

class FakeCounts extends IStockCountRepository {
  public readonly calls: string[] = [];
  public count: IStockCount | null = null;
  public lines: Array<ICountedLine & { name: string }> = [];
  public uncountable: string[] = [];
  public ledgerRows: ICountLedgerRow[] = [];
  public costs = new Map<string, string | null>();

  public async lockCounts(): Promise<void> {
    this.calls.push('lockCounts');
  }
  public async findCurrent(): Promise<IStockCount | null> {
    return this.count && this.count.status !== 'confirmed' ? this.count : null;
  }
  public async lockById(id: string): Promise<IStockCount | null> {
    this.calls.push('lockById');
    return this.count?.id === id ? this.count : null;
  }
  public async createDraft(countedBy: string): Promise<IStockCount> {
    this.calls.push('createDraft');
    this.count = { id: 'count-1', status: 'draft', countedBy, submittedAt: null, confirmedBy: null, confirmedAt: null };
    return this.count;
  }
  public async replaceLines(_countId: string, lines: readonly ICountLineInput[]): Promise<void> {
    this.calls.push('replaceLines');
    this.lines = lines.map((line) => ({
      inventoryItemId: line.inventoryItemId,
      countedQty: line.countedQty ?? '',
      systemQty: null,
      name: line.inventoryItemId === JAMESON ? 'Jameson' : 'Gin',
    }));
  }
  public async findUncountable(itemIds: readonly string[]): Promise<string[]> {
    return itemIds.filter((id) => this.uncountable.includes(id));
  }
  public async findDraftLines(): Promise<IDraftLine[]> {
    return this.lines.map((line) => ({
      inventoryItemId: line.inventoryItemId,
      name: line.name,
      unit: 'ml',
      countedQty: line.countedQty === '' ? null : line.countedQty,
    }));
  }
  public async findCountedLines(): Promise<ICountedLine[]> {
    return this.lines
      .filter((line) => line.countedQty !== '')
      .map((line) => ({ inventoryItemId: line.inventoryItemId, countedQty: line.countedQty, systemQty: line.systemQty }));
  }
  public async freezeSystemQty(_countId: string, frozen: readonly IFrozenQty[]): Promise<void> {
    this.calls.push('freezeSystemQty');
    for (const row of frozen) {
      const line = this.lines.find((candidate) => candidate.inventoryItemId === row.inventoryItemId);
      if (line) line.systemQty = row.systemQty;
    }
  }
  public async markSubmitted(): Promise<IStockCount> {
    this.calls.push('markSubmitted');
    this.count = { ...this.requireCount(), status: 'submitted', submittedAt: T0 };
    return this.count;
  }
  public async markConfirmed(_id: string, confirmedBy: string): Promise<IStockCount> {
    this.calls.push('markConfirmed');
    this.count = { ...this.requireCount(), status: 'confirmed', confirmedBy, confirmedAt: T0 };
    return this.count;
  }
  public async findVarianceLines(): Promise<IVarianceLine[]> {
    return this.lines
      .filter((line) => line.countedQty !== '')
      .map((line): IVarianceLine => ({
        inventoryItemId: line.inventoryItemId,
        name: line.name,
        unit: 'ml',
        countedQty: line.countedQty,
        systemQty: line.systemQty ?? '',
        averageCost: this.costs.get(line.inventoryItemId) ?? null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  public async findLedgerRows(): Promise<ICountLedgerRow[]> {
    return this.ledgerRows;
  }
  private requireCount(): IStockCount {
    if (!this.count) throw new Error('no count');
    return this.count;
  }
}

class FakeLedger extends IStockLedgerRepository {
  public items = new Map<string, ILedgerItem>();
  public locked: string[][] = [];

  public async recipeUsesFor(): Promise<IRecipeUse[]> {
    return [];
  }
  public async lockItems(itemIds: string[]): Promise<ILedgerItem[]> {
    this.locked.push([...itemIds]);
    return itemIds.flatMap((id) => {
      const item = this.items.get(id);
      return item ? [item] : [];
    });
  }
  public async saveOnHand(): Promise<void> {}
  public async saveAverageCost(): Promise<void> {}
  public async insertEntries(): Promise<void> {}
  public async findOpenLoss(): Promise<ILedgerRow | null> {
    return null;
  }
  public async findManualAdjustment(): Promise<ILedgerRow | null> {
    return null;
  }
  public async usageRowsFor(): Promise<IUsageRow[]> {
    return [];
  }
  public async answeredLineIds(): Promise<Set<string>> {
    return new Set();
  }
  public async purchaseRowsFor(): Promise<ILedgerRow[]> {
    return [];
  }
}

function item(id: string, name: string, quantityOnHand: string, averageCost: string, fields: Partial<ILedgerItem> = {}): ILedgerItem {
  return {
    id,
    name,
    category: 'A',
    isActive: true,
    auto86Enabled: true,
    quantityOnHand,
    lowStockThreshold: null,
    averageCost,
    ...fields,
  };
}

describe('StockCountService (BRIEF-096 P-1 … P-6)', () => {
  let counts: FakeCounts;
  let ledger: FakeLedger;
  let moves: ILedgerEntry[][];
  let resolutions: ICountResolution[];
  let published: StockChange[];
  let service: StockCountService;
  const change: StockChange = { crossings: [] };

  beforeEach(() => {
    counts = new FakeCounts();
    ledger = new FakeLedger();
    moves = [];
    resolutions = [];
    published = [];
    ledger.items.set(JAMESON, item(JAMESON, 'Jameson', '1000.000', '1.0000'));
    ledger.items.set(GIN, item(GIN, 'Gin', '500.000', '2.0000'));
    counts.costs.set(JAMESON, '1.0000');
    counts.costs.set(GIN, '2.0000');
    const deduction = {
      applyStockMoves: async (entries: ILedgerEntry[]): Promise<StockChange> => {
        moves.push(entries);
        counts.ledgerRows = entries.map((entry) => ({
          deltaQuantity: entry.deltaQuantity,
          unitCostSnapshot: entry.unitCostSnapshot,
        }));
        return change;
      },
    } as Pick<StockDeductionService, 'applyStockMoves'>;
    const availability = {
      resolveOverridesAtCount: async (resolution: ICountResolution) => {
        resolutions.push(resolution);
      },
      notifyStockChanged: async (published_: StockChange) => {
        published.push(published_);
      },
    } as Pick<StockAvailabilityService, 'resolveOverridesAtCount' | 'notifyStockChanged'>;
    const names = {
      namesOf: async (ids: ReadonlyArray<string | null>) =>
        new Map(ids.filter((id): id is string => id !== null).map((id) => [id, 'Manager M'])),
    } as Pick<StaffNamesService, 'namesOf'>;
    service = new StockCountService(
      counts,
      ledger,
      deduction as StockDeductionService,
      availability as StockAvailabilityService,
      names as StaffNamesService,
    );
  });

  async function submitted(lines: ICountLineInput[]): Promise<string> {
    await service.putDraft(MANAGER, lines);
    return (await service.submit()).id;
  }

  it('creates the draft under the count lock and never returns a system quantity', async () => {
    const draft = await service.putDraft(MANAGER, [{ inventoryItemId: JAMESON, countedQty: '980' }]);

    expect(counts.calls).toEqual(['lockCounts', 'createDraft', 'replaceLines']);
    expect(draft).toEqual({
      id: 'count-1',
      status: 'draft',
      countedBy: { staffId: MANAGER, displayName: 'Manager M' },
      lines: [{ inventoryItemId: JAMESON, name: 'Jameson', unit: 'ml', countedQty: '980' }],
    });
  });

  it('refuses an uncountable item before any write', async () => {
    counts.uncountable = [GIN];

    await expect(service.putDraft(MANAGER, [{ inventoryItemId: GIN, countedQty: '1' }])).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
    expect(counts.calls).toEqual(['lockCounts']);
  });

  it('refuses a PUT while a count waits for confirm', async () => {
    await submitted([{ inventoryItemId: JAMESON, countedQty: '980' }]);

    await expect(service.putDraft(MANAGER, [{ inventoryItemId: JAMESON, countedQty: '1' }])).rejects.toMatchObject({
      code: 'CONFLICT',
      status: 409,
    });
  });

  it('submit freezes the locked on-hand and returns the variance; a second submit writes nothing', async () => {
    await service.putDraft(MANAGER, [
      { inventoryItemId: JAMESON, countedQty: '980' },
      { inventoryItemId: GIN, countedQty: '480' },
    ]);

    const variance = await service.submit();
    counts.calls.length = 0;
    const again = await service.submit();

    expect(variance).toEqual({
      id: 'count-1',
      status: 'submitted',
      submittedAt: T0.toISOString(),
      lines: [
        { inventoryItemId: GIN, name: 'Gin', unit: 'ml', countedQty: '480', systemQty: '500.000', difference: '-20.000', differenceValue: '-40.00' },
        { inventoryItemId: JAMESON, name: 'Jameson', unit: 'ml', countedQty: '980', systemQty: '1000.000', difference: '-20.000', differenceValue: '-20.00' },
      ],
      totalDifferenceValue: '-60.00',
    });
    expect(ledger.locked).toEqual([[JAMESON, GIN].sort()]);
    expect(again).toEqual(variance);
    expect(counts.calls).toEqual(['lockCounts']);
  });

  it('submit with no current count is 404, with only blank lines 400', async () => {
    await expect(service.submit()).rejects.toMatchObject({ status: 404 });
    await service.putDraft(MANAGER, []);
    await expect(service.submit()).rejects.toThrow(DomainException);
    expect(counts.count?.status).toBe('draft');
  });

  it('submit refuses an item archived since the PUT and keeps the draft', async () => {
    await service.putDraft(MANAGER, [{ inventoryItemId: GIN, countedQty: '480' }]);
    ledger.items.set(GIN, item(GIN, 'Gin', '500.000', '2.0000', { isActive: false }));

    await expect(service.submit()).rejects.toMatchObject({ code: 'VALIDATION_ERROR', message: 'รายการนี้นับไม่ได้' });
    expect(counts.calls).not.toContain('markSubmitted');
  });

  it('confirm settles claims before writing count rows, skips archived lines and publishes after', async () => {
    const countId = await submitted([
      { inventoryItemId: JAMESON, countedQty: '980' },
      { inventoryItemId: GIN, countedQty: '480' },
    ]);
    ledger.items.set(GIN, item(GIN, 'Gin', '500.000', '2.0000', { category: 'C' }));
    ledger.items.set(JAMESON, item(JAMESON, 'Jameson', '900.000', '1.0000'));

    const result = await service.confirm(countId, MANAGER);

    expect(resolutions).toEqual([
      { countId, lines: [{ inventoryItemId: JAMESON, frozenSystemQty: '1000.000', countedQty: '980' }] },
    ]);
    expect(moves).toEqual([
      [
        {
          inventoryItemId: JAMESON,
          txType: 'count',
          deltaQuantity: '-20.000',
          unitCostSnapshot: '1.0000',
          reason: null,
          notes: null,
          referenceType: 'stock_count',
          referenceId: countId,
          createdBy: MANAGER,
        },
      ],
    ]);
    expect(result).toEqual({
      id: countId,
      status: 'confirmed',
      confirmedAt: T0.toISOString(),
      applied: 1,
      totalDifferenceValue: '-20.00',
    });
    expect(published).toEqual([change]);
  });

  it('a zero difference writes no row; a replay returns the stored result and moves nothing', async () => {
    const countId = await submitted([
      { inventoryItemId: JAMESON, countedQty: '1000' },
      { inventoryItemId: GIN, countedQty: '480' },
    ]);
    const first = await service.confirm(countId, MANAGER);
    counts.costs.set(GIN, '3.0000');

    const again = await service.confirm(countId, MANAGER);

    expect(moves).toHaveLength(1);
    expect(moves[0]?.map((entry) => entry.inventoryItemId)).toEqual([GIN]);
    expect(again).toEqual(first);
    expect(published).toEqual([change, { crossings: [] }]);
  });

  it('confirming a draft is 409 INVALID_STATE_TRANSITION and an unknown id 404', async () => {
    await service.putDraft(MANAGER, [{ inventoryItemId: JAMESON, countedQty: '980' }]);

    await expect(service.confirm('count-1', MANAGER)).rejects.toMatchObject({ code: 'INVALID_STATE_TRANSITION' });
    await expect(service.confirm('nope', MANAGER)).rejects.toMatchObject({ status: 404 });
  });
});
