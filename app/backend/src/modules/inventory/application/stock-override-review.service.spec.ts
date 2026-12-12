import type {
  IOverrideCheckInput,
  IOverrideReviewRow,
  IStockOverrideReviewRepository,
} from '../domain/ports/stock-override-review.repository.port.js';
import type { StaffNamesService } from './staff-names.service.js';
import { StockOverrideReviewService } from './stock-override-review.service.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => () => undefined,
}));

const ROW_ID = '00000000-0000-4000-8000-0000000000a1';
const CLAIMER = '00000000-0000-4000-8000-000000000001';
const MANAGER = '00000000-0000-4000-8000-000000000002';
const GONE = '00000000-0000-4000-8000-000000000003';
const T0 = new Date('2026-12-12T10:00:00.000Z');
const T1 = new Date('2026-12-12T12:00:00.000Z');

function row(overrides: Partial<IOverrideReviewRow> = {}): IOverrideReviewRow {
  return {
    id: ROW_ID,
    inventoryItemId: 'item',
    itemName: 'K1',
    unit: 'ml',
    containerName: null,
    containerSize: null,
    menuItemId: 'menu',
    staffId: CLAIMER,
    createdAt: T0,
    systemQty: '0.000',
    claimedQty: '300.000',
    status: 'unmet',
    unmetQty: '150.000',
    unmetValue: '225.00',
    resolvedByType: 'count',
    resolvedAt: T1,
    clearedAt: null,
    checkedBy: null,
    checkedAt: null,
    checkNote: null,
    ...overrides,
  };
}

describe('StockOverrideReviewService (BRIEF-108 P-1, P-2)', () => {
  let stored: IOverrideReviewRow | null;
  let marked: IOverrideCheckInput[];
  let askedStatus: Array<string | null>;
  let namesAsked: Array<ReadonlyArray<string | null>>;
  let service: StockOverrideReviewService;

  beforeEach(() => {
    stored = row();
    marked = [];
    askedStatus = [];
    namesAsked = [];
    const repository = {
      list: async (status: string | null) => {
        askedStatus.push(status);
        return stored ? [stored] : [];
      },
      findRow: async () => stored,
      lockCheckedAt: async () => (stored ? { checkedAt: stored.checkedAt } : null),
      markChecked: async (input: IOverrideCheckInput) => {
        marked.push(input);
        if (stored) stored = { ...stored, checkedBy: input.staffId, checkedAt: T1, checkNote: input.note };
      },
    } as Partial<IStockOverrideReviewRepository>;
    const names = {
      namesOf: async (ids: ReadonlyArray<string | null>) => {
        namesAsked.push(ids);
        return new Map<string, string | null>([
          [CLAIMER, 'Staff S'],
          [MANAGER, 'Manager M'],
          [GONE, null],
        ]);
      },
    } as Partial<StaffNamesService>;
    service = new StockOverrideReviewService(repository as IStockOverrideReviewRepository, names as StaffNamesService);
  });

  it('lists with the status filter and maps names, dates and the unmet value', async () => {
    const list = await service.list('unmet');

    expect(askedStatus).toEqual(['unmet']);
    expect(list.items).toEqual([
      expect.objectContaining({
        id: ROW_ID,
        staff: { staffId: CLAIMER, displayName: 'Staff S' },
        createdAt: T0.toISOString(),
        unmetValue: '225.00',
        resolvedAt: T1.toISOString(),
        checkedBy: null,
        checkedAt: null,
      }),
    ]);
  });

  it('checks once: stamps the caller and note, then answers the stored row', async () => {
    const result = await service.check({ overrideId: ROW_ID, staffId: MANAGER, note: 'ถังรั่ว' });

    expect(marked).toEqual([{ overrideId: ROW_ID, staffId: MANAGER, note: 'ถังรั่ว' }]);
    expect(result).toMatchObject({
      checkedBy: { staffId: MANAGER, displayName: 'Manager M' },
      checkedAt: T1.toISOString(),
      checkNote: 'ถังรั่ว',
    });
    expect(namesAsked).toEqual([[CLAIMER, MANAGER]]);
  });

  it('an already checked row is returned unchanged without a second write', async () => {
    stored = row({ checkedBy: MANAGER, checkedAt: T0, checkNote: 'ถังรั่ว' });

    const result = await service.check({ overrideId: ROW_ID, staffId: CLAIMER, note: 'x' });

    expect(marked).toEqual([]);
    expect(result).toMatchObject({ checkedAt: T0.toISOString(), checkNote: 'ถังรั่ว' });
  });

  it('an unknown id is 404 NOT_FOUND "ไม่พบรายการนี้"', async () => {
    stored = null;

    await expect(service.check({ overrideId: ROW_ID, staffId: MANAGER, note: null })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'ไม่พบรายการนี้',
    });
    expect(marked).toEqual([]);
  });

  it('a staff id IAM no longer knows reads a null name', async () => {
    stored = row({ staffId: GONE });

    const list = await service.list(null);

    expect(askedStatus).toEqual([null]);
    expect(list.items[0]?.staff).toEqual({ staffId: GONE, displayName: null });
  });
});
