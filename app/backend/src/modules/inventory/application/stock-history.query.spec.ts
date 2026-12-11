import type { IStockHistoryRepository } from '../domain/ports/stock-history.repository.port.js';
import type { IHistoryPageQuery, IHistoryRow } from '../domain/stock-loss.types.js';
import type { StaffNamesService } from './staff-names.service.js';
import { StockHistoryQuery } from './stock-history.query.js';

const STAFF = '00000000-0000-4000-8000-000000000001';
const CURSOR_ID = '00000000-0000-4000-8000-0000000000aa';
const T0 = new Date('2026-12-11T10:00:00.000Z');

function row(index: number, createdBy: string | null = STAFF): IHistoryRow {
  return {
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    inventoryItemId: 'item',
    itemName: 'Jameson',
    txType: 'adjustment',
    deltaQuantity: '-1.000',
    reason: 'spill',
    notes: null,
    unitCostSnapshot: '1.0000',
    referenceType: 'manual',
    referenceId: null,
    createdBy,
    createdAt: T0,
  };
}

describe('StockHistoryQuery (BRIEF-094 P-9)', () => {
  let rows: IHistoryRow[];
  let known: Set<string>;
  let asked: IHistoryPageQuery[];
  let service: StockHistoryQuery;

  beforeEach(() => {
    rows = [];
    known = new Set([CURSOR_ID]);
    asked = [];
    const history = {
      exists: async (id: string) => known.has(id),
      page: async (query: IHistoryPageQuery) => {
        asked.push(query);
        return rows;
      },
    } as Partial<IStockHistoryRepository>;
    const names = { namesOf: async () => new Map([[STAFF, 'Manager M']]) } as Partial<StaffNamesService>;
    service = new StockHistoryQuery(history as IStockHistoryRepository, names as StaffNamesService);
  });

  it('asks for one row past the page and returns a base64url cursor of the 50th row', async () => {
    rows = Array.from({ length: 51 }, (_unused, index) => row(index + 1));
    const page = await service.page({ itemId: 'item', type: 'adjustment' });

    expect(asked).toEqual([{ inventoryItemId: 'item', txType: 'adjustment', cursorId: null, limit: 51 }]);
    expect(page.items).toHaveLength(50);
    const fiftieth = rows[49];
    if (!fiftieth) throw new Error('fixture row 50 missing');
    expect(page.nextCursor).toBe(Buffer.from(fiftieth.id, 'utf8').toString('base64url'));
    expect(page.items[0]?.createdBy).toEqual({ staffId: STAFF, displayName: 'Manager M' });
  });

  it('ends with a null cursor and keeps a null author null', async () => {
    rows = [row(1, null)];
    const page = await service.page({});
    expect(page.nextCursor).toBeNull();
    expect(page.items[0]?.createdBy).toBeNull();
  });

  it('decodes a cursor to the row id', async () => {
    await service.page({ cursor: Buffer.from(CURSOR_ID, 'utf8').toString('base64url') });
    expect(asked[0]?.cursorId).toBe(CURSOR_ID);
  });

  it.each(['bad', Buffer.from('00000000-0000-4000-8000-0000000000bb', 'utf8').toString('base64url')])(
    'refuses a malformed or unknown cursor %s with 400',
    async (cursor) => {
      await expect(service.page({ cursor })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
      expect(asked).toEqual([]);
    },
  );
});
