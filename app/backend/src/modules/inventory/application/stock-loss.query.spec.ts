import type { IStockLossRepository } from '../domain/ports/stock-loss.repository.port.js';
import type { IItemLossQuery, ILossListQuery } from '../domain/stock-loss.types.js';
import type { StaffNamesService } from './staff-names.service.js';
import { StockLossReport } from './stock-loss.query.js';

const STAFF = '00000000-0000-4000-8000-000000000001';
const MANAGER = '00000000-0000-4000-8000-000000000002';
// 2026-12-11 03:00 Bangkok: before the 06:00 cut-off, so the business date is 2026-12-10.
const NOW = new Date('2026-12-10T20:00:00.000Z');
const T0 = new Date('2026-12-10T15:00:00.000Z');

describe('StockLossReport (BRIEF-094 P-6)', () => {
  let listed: ILossListQuery[];
  let detailed: IItemLossQuery[];
  let countQueries: IItemLossQuery[];
  let service: StockLossReport;

  beforeEach(() => {
    listed = [];
    detailed = [];
    countQueries = [];
    const loss = {
      readVenueRules: async () => ({ lossThresholdPct: '10.00', businessDayCutoff: '06:00:00' }),
      listLoss: async (query: ILossListQuery) => {
        listed.push(query);
        return [];
      },
      findLossItem: async (id: string) =>
        id === 'item' ? { id, name: 'Jameson', unit: 'ml' as const, containerName: 'ขวด', containerSize: '700.000' } : null,
      listItemOpens: async (query: IItemLossQuery) => {
        detailed.push(query);
        return [
          { id: 'o2', openedAt: T0, openedBy: STAFF, size: '700.000', used: '600.000', missing: '100.000', pct: '14.29', overThreshold: true, soldBeyond: false },
        ];
      },
      listExplanations: async () => [
        { id: 'e1', containerOpenId: 'o2', qty: '40.000', reason: 'spill' as const, note: 'ขวดหล่น', createdBy: MANAGER, createdAt: T0 },
      ],
      listResolvedOverrides: async () => [
        { id: 's1', menuItemId: 'm1', claimedQty: '30.000', status: 'unmet' as const, unmetQty: '30.000', createdAt: T0 },
      ],
      listCountResolvedOverrides: async (query: IItemLossQuery) => {
        countQueries.push(query);
        return [
          { id: 's2', menuItemId: 'm2', claimedQty: '300.000', status: 'unmet' as const, unmetQty: '60.000', createdAt: T0 },
        ];
      },
    } as Partial<IStockLossRepository>;
    const names = {
      namesOf: async () =>
        new Map<string, string | null>([
          [STAFF, 'Staff S'],
          [MANAGER, null],
        ]),
    } as Partial<StaffNamesService>;
    service = new StockLossReport(loss as IStockLossRepository, names as StaffNamesService, { now: () => NOW });
  });

  it('defaults to the 7 business days up to today, from cut-off to cut-off', async () => {
    await service.list({});
    expect(listed).toEqual([
      { start: new Date('2026-12-03T23:00:00.000Z'), end: new Date('2026-12-10T23:00:00.000Z'), flaggedOnly: false },
    ]);
  });

  it('uses the given dates inclusively and passes flagged=true', async () => {
    await service.list({ from: '2026-12-01', to: '2026-12-01', flagged: 'true' });
    expect(listed).toEqual([
      { start: new Date('2026-11-30T23:00:00.000Z'), end: new Date('2026-12-01T23:00:00.000Z'), flaggedOnly: true },
    ]);
  });

  it('accepts exactly 92 days', async () => {
    await service.list({ from: '2026-01-01', to: '2026-04-02' });
    expect(listed).toHaveLength(1);
  });

  it.each([
    [{ from: '2026-12-02', to: '2026-12-01' }],
    [{ from: '2026-01-01', to: '2026-04-03' }],
  ])('refuses %j with 400', async (query) => {
    await expect(service.list(query)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(listed).toEqual([]);
  });

  it('builds the detail with names, explanations under their open, and resolved overrides', async () => {
    const detail = await service.detail('item', { from: '2026-12-10', to: '2026-12-10' });

    expect(detailed[0]?.inventoryItemId).toBe('item');
    expect(detail.opens[0]).toMatchObject({
      id: 'o2',
      openedBy: { staffId: STAFF, displayName: 'Staff S' },
      explanations: [{ id: 'e1', qty: '40.000', createdBy: { staffId: MANAGER, displayName: null } }],
    });
    expect(detail.overrides).toEqual([
      { id: 's1', menuItemId: 'm1', claimedQty: '30.000', status: 'unmet', unmetQty: '30.000', createdAt: T0.toISOString() },
      { id: 's2', menuItemId: 'm2', claimedQty: '300.000', status: 'unmet', unmetQty: '60.000', createdAt: T0.toISOString() },
    ]);
    // BRIEF-096 P-9: count-settled claims are read for the same item and window as the opens.
    expect(countQueries).toEqual(detailed);
  });

  it('answers 404 for an unknown item', async () => {
    await expect(service.detail('missing', {})).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
