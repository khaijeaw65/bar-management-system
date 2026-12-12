import { describe, expect, it, vi } from 'vitest';
import type { IStockCostRepository } from '../domain/ports/stock-cost.repository.port.js';
import type { ILineCostRow } from '../domain/stock-cost.types.js';
import { StockCostQuery } from './stock-cost.query.js';

const HIGHBALL = 'item-highball';

function row(overrides: Partial<ILineCostRow>): ILineCostRow {
  return { bucket: 'sold', menuItemId: null, cost: '0.00', lines: 1, quantity: 1, linesWithoutCost: 0, ...overrides };
}

function queryOver(rows: ILineCostRow[], loss: string) {
  const repository = {
    lineCosts: vi.fn().mockResolvedValue(rows),
    lossCost: vi.fn().mockResolvedValue(loss),
  } satisfies IStockCostRepository;
  return { repository, query: new StockCostQuery(repository) };
}

describe('StockCostQuery', () => {
  it('splits the bucket totals from the sold rows per menu item', async () => {
    const { query } = queryOver(
      [
        row({ cost: '174.00', lines: 5, quantity: 8, linesWithoutCost: 1 }),
        row({ menuItemId: HIGHBALL, cost: '174.00', lines: 3, quantity: 4, linesWithoutCost: 1 }),
        row({ bucket: 'comp', cost: '46.00' }),
        row({ bucket: 'comp', menuItemId: HIGHBALL, cost: '46.00' }),
        row({ bucket: 'waste', cost: '46.00', linesWithoutCost: 1 }),
        row({ bucket: 'returned', lines: 2, quantity: 2 }),
      ],
      '128.00',
    );

    expect(await query.costByBucket('2026-11-01', '2026-11-30')).toEqual({
      sold: { cost: '174.00', lines: 5 },
      comp: { cost: '46.00', lines: 1 },
      waste: { cost: '46.00', lines: 1 },
      returned: { lines: 2 },
      loss: '128.00',
      linesWithoutCost: 2,
      soldByMenuItem: [{ menuItemId: HIGHBALL, cost: '174.00', quantity: 4 }],
    });
  });

  it('reports zeros for a period with no lines', async () => {
    const { query } = queryOver([], '0.00');

    expect(await query.costByBucket('2026-05-01', '2026-05-31')).toEqual({
      sold: { cost: '0.00', lines: 0 },
      comp: { cost: '0.00', lines: 0 },
      waste: { cost: '0.00', lines: 0 },
      returned: { lines: 0 },
      loss: '0.00',
      linesWithoutCost: 0,
      soldByMenuItem: [],
    });
  });

  it('passes the line cut-off through to the reads', async () => {
    const { query, repository } = queryOver([], '0.00');
    const linesBefore = new Date('2026-12-06T21:00:00+07:00');

    await query.costByBucket('2026-12-06', '2026-12-06', linesBefore);

    expect(repository.lineCosts).toHaveBeenCalledWith({ from: '2026-12-06', to: '2026-12-06', linesBefore });
  });
});
