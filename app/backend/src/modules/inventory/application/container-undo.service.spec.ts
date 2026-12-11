import type { IContainerOpen } from '../domain/container-open.types.js';
import type { IContainerOpenRepository } from '../domain/ports/container-open.repository.port.js';
import type { IStockItemRepository } from '../domain/ports/stock-item.repository.port.js';
import type { ILedgerEntry, ILedgerRow, IStockLedgerRepository } from '../domain/ports/stock-ledger.repository.port.js';
import type { StockChange } from '../domain/stock-ledger.types.js';
import { ContainerUndoService } from './container-undo.service.js';
import type { StockAvailabilityService } from './stock-availability.service.js';
import type { StockDeductionService } from './stock-deduction.service.js';

vi.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => () => undefined,
}));

const ITEM = '00000000-0000-4000-8000-000000000001';
const OPENER = '00000000-0000-4000-8000-000000000002';
const OTHER = '00000000-0000-4000-8000-000000000003';
const OPENED_AT = new Date('2026-12-11T10:00:00.000Z');
const UNDONE_AT = new Date('2026-12-11T10:00:03.000Z');

function openRow(fields: Partial<IContainerOpen> = {}): IContainerOpen {
  return {
    id: 'open-2',
    inventoryItemId: ITEM,
    openedBy: OPENER,
    openedAt: OPENED_AT,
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

describe('ContainerUndoService (BRIEF-094 P-4)', () => {
  let current: IContainerOpen | null;
  let latest: IContainerOpen | null;
  let seconds: number;
  let lossRow: ILedgerRow | null;
  let calls: string[];
  let moves: ILedgerEntry[][];
  let service: ContainerUndoService;

  beforeEach(() => {
    current = openRow();
    latest = current;
    seconds = 2;
    lossRow = { id: 'tx-1', inventoryItemId: ITEM, deltaQuantity: '-100.000', unitCostSnapshot: '1.0000' };
    calls = [];
    moves = [];
    const opens = {
      findById: async () => current,
      lockById: async () => {
        calls.push('lock open');
        return current;
      },
      secondsSinceOpened: async () => seconds,
      findLatestActive: async () => latest,
      markUndone: async () => {
        calls.push('mark undone');
        return openRow({ undoneAt: UNDONE_AT });
      },
    } as Partial<IContainerOpenRepository>;
    const items = {
      lockById: async () => {
        calls.push('lock item');
        return null;
      },
    } as Partial<IStockItemRepository>;
    const ledger = { findOpenLoss: async () => lossRow } as Partial<IStockLedgerRepository>;
    const deduction = {
      applyStockMoves: async (entries: ILedgerEntry[]): Promise<StockChange> => {
        calls.push('answer loss');
        moves.push(entries);
        return { crossings: [] };
      },
    } as Partial<StockDeductionService>;
    const availability = {
      reopenOverridesOf: async () => {
        calls.push('reopen overrides');
      },
      notifyStockChanged: async () => {
        calls.push('publish');
      },
    } as Partial<StockAvailabilityService>;
    service = new ContainerUndoService(
      opens as IContainerOpenRepository,
      items as IStockItemRepository,
      ledger as IStockLedgerRepository,
      deduction as StockDeductionService,
      availability as StockAvailabilityService,
    );
  });

  it('locks item then open, marks undone, reopens overrides, answers the loss row, then publishes', async () => {
    const result = await service.undo({ openId: 'open-2', staffId: OPENER });

    expect(result).toEqual({ id: 'open-2', undoneAt: UNDONE_AT });
    expect(calls).toEqual(['lock item', 'lock open', 'mark undone', 'reopen overrides', 'answer loss', 'publish']);
    expect(moves).toEqual([
      [
        {
          inventoryItemId: ITEM,
          txType: 'loss',
          deltaQuantity: '100.000',
          unitCostSnapshot: '1.0000',
          reason: 'undo',
          notes: null,
          referenceType: 'container_open',
          referenceId: 'open-2',
          createdBy: OPENER,
        },
      ],
    ]);
  });

  it('moves no stock when the open wrote no loss row', async () => {
    lossRow = null;
    await service.undo({ openId: 'open-2', staffId: OPENER });
    expect(moves).toEqual([]);
  });

  it('replays an undone open with its stored time, before any other check', async () => {
    current = openRow({ undoneAt: UNDONE_AT });
    seconds = 60;
    expect(await service.undo({ openId: 'open-2', staffId: OTHER })).toEqual({ id: 'open-2', undoneAt: UNDONE_AT });
    expect(calls).not.toContain('mark undone');
  });

  it('refuses an unknown open (404), another staff (403), an old open and a not-latest open (409)', async () => {
    current = null;
    await expect(service.undo({ openId: 'x', staffId: OPENER })).rejects.toMatchObject({ code: 'NOT_FOUND' });

    current = openRow();
    await expect(service.undo({ openId: 'open-2', staffId: OTHER })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    seconds = 5.5;
    await expect(service.undo({ openId: 'open-2', staffId: OPENER })).rejects.toMatchObject({
      code: 'UNDO_WINDOW_EXPIRED',
    });

    seconds = 1;
    latest = openRow({ id: 'open-3' });
    await expect(service.undo({ openId: 'open-2', staffId: OPENER })).rejects.toMatchObject({
      code: 'UNDO_WINDOW_EXPIRED',
    });
    expect(calls).not.toContain('mark undone');
  });
});
