import type { IContainerOpen } from '../domain/container-open.types.js';
import type { IContainerOpenRepository } from '../domain/ports/container-open.repository.port.js';
import type { IStockLossRepository } from '../domain/ports/stock-loss.repository.port.js';
import type { IExplanationRow, INewExplanation } from '../domain/stock-loss.types.js';
import { LossExplanationService } from './loss-explanation.service.js';
import type { StaffNamesService } from './staff-names.service.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => () => undefined,
}));

const STAFF = '00000000-0000-4000-8000-000000000001';
const CREATED_AT = new Date('2026-12-11T10:00:00.000Z');

function openRow(fields: Partial<IContainerOpen> = {}): IContainerOpen {
  return {
    id: 'open-2',
    inventoryItemId: 'item',
    openedBy: STAFF,
    openedAt: CREATED_AT,
    clientKey: 'k2',
    containerSizeSnapshot: '700.000',
    usedSincePrevious: '600.000',
    missing: '100.000',
    missingPct: '14.29',
    overThreshold: true,
    soldBeyond: false,
    undoneAt: null,
    ...fields,
  };
}

describe('LossExplanationService (BRIEF-094 P-7)', () => {
  let open: IContainerOpen | null;
  let explained: string;
  let inserted: INewExplanation[];
  let service: LossExplanationService;

  beforeEach(() => {
    open = openRow();
    explained = '60.000';
    inserted = [];
    const opens = { lockById: async () => open } as Partial<IContainerOpenRepository>;
    const loss = {
      sumExplained: async () => explained,
      insertExplanation: async (row: INewExplanation): Promise<IExplanationRow> => {
        inserted.push(row);
        return { id: 'e-1', ...row, createdAt: CREATED_AT };
      },
    } as Partial<IStockLossRepository>;
    const names = { namesOf: async () => new Map([[STAFF, 'Manager M']]) } as Partial<StaffNamesService>;
    service = new LossExplanationService(
      opens as IContainerOpenRepository,
      loss as IStockLossRepository,
      names as StaffNamesService,
    );
  });

  it('stores the remaining amount at DB scale and returns it with the author name', async () => {
    const row = await service.explain({ openId: 'open-2', qty: '40', reason: 'spill', note: null, staffId: STAFF });
    const result = await service.present(row);

    expect(inserted).toEqual([{ containerOpenId: 'open-2', qty: '40.000', reason: 'spill', note: null, createdBy: STAFF }]);
    expect(result).toEqual({
      id: 'e-1',
      qty: '40.000',
      reason: 'spill',
      note: null,
      createdBy: { staffId: STAFF, displayName: 'Manager M' },
      createdAt: CREATED_AT.toISOString(),
    });
  });

  it.each([
    ['more than missing − explained', () => undefined, '40.001', 'VALIDATION_ERROR'],
    ['an undone open', () => (open = openRow({ undoneAt: CREATED_AT })), '1', 'VALIDATION_ERROR'],
    ['a first open', () => (open = openRow({ missing: null, usedSincePrevious: null })), '1', 'VALIDATION_ERROR'],
    ['an unknown open', () => (open = null), '1', 'NOT_FOUND'],
  ])('refuses %s and writes nothing', async (_label, arrange, qty, code) => {
    arrange();
    await expect(
      service.explain({ openId: 'open-2', qty, reason: 'spill', note: null, staffId: STAFF }),
    ).rejects.toMatchObject({ code });
    expect(inserted).toEqual([]);
  });
});
