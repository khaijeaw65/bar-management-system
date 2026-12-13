import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Clock } from '../../../common/clock.js';
import type { StockCostQuery } from '../../inventory/application/stock-cost.query.js';
import type { ICostByBucket } from '../../inventory/domain/stock-cost.types.js';
import type { IRecurringExpense } from '../domain/finance.types.js';
import { IExpenseListQuery } from '../domain/ports/expense-list.query.port.js';
import type { IOtherIncomeQuery } from '../domain/ports/other-income.query.port.js';
import type { IPnlQuery } from '../domain/ports/pnl.query.port.js';
import type { FinanceTodayService } from './finance-today.service.js';
import { PnlLedgerService } from './pnl-ledger.service.js';
import { PnlService } from './pnl.service.js';

const TODAY = '2026-12-13';
const NOW = new Date('2026-12-13T21:00:00+07:00');

function fakeOf<T extends object>(prototype: T | object, members: Partial<T> = {}): T {
  return Object.assign(Object.create(prototype), members);
}

const NO_COST: ICostByBucket = {
  sold: { cost: '0.00', lines: 0 },
  comp: { cost: '0.00', lines: 0 },
  waste: { cost: '0.00', lines: 0 },
  returned: { lines: 0 },
  loss: '0.00',
  linesWithoutCost: 0,
  soldByMenuItem: [],
};

const RENT: IRecurringExpense = {
  id: 't-rent',
  categoryId: 'c-rent',
  categoryName: 'ค่าเช่า',
  categoryDeleted: false,
  name: 'ค่าเช่า',
  amount: '1000.00',
  activeFrom: '2026-01-01',
  activeUntil: null,
  createdAt: NOW,
};

describe('PnlService', () => {
  const costByBucket = vi.fn<StockCostQuery['costByBucket']>();
  const revenueByMonth = vi.fn<IPnlQuery['revenueByMonth']>();
  const itemSales = vi.fn<IPnlQuery['itemSales']>();
  const manualTotals = vi.fn<IExpenseListQuery['manualTotals']>();
  const templatesStartedBy = vi.fn<IExpenseListQuery['templatesStartedBy']>();
  const sourcedTotals = vi.fn<IExpenseListQuery['sourcedTotals']>();
  const totalsByMonth = vi.fn<IOtherIncomeQuery['totalsByMonth']>();
  const today = vi.fn<FinanceTodayService['today']>();
  let service: PnlService;

  beforeEach(() => {
    vi.resetAllMocks();
    costByBucket.mockResolvedValue(NO_COST);
    revenueByMonth.mockResolvedValue([]);
    manualTotals.mockResolvedValue([]);
    templatesStartedBy.mockResolvedValue([RENT]);
    sourcedTotals.mockResolvedValue([]);
    totalsByMonth.mockResolvedValue([]);
    today.mockResolvedValue(TODAY);
    const pnlQuery = { revenueByMonth, itemSales };
    const stockCostQuery = fakeOf<StockCostQuery>({}, { costByBucket });
    const ledger = new PnlLedgerService(
      pnlQuery,
      stockCostQuery,
      fakeOf<IExpenseListQuery>(IExpenseListQuery.prototype, { manualTotals, templatesStartedBy, sourcedTotals }),
      { totalsByMonth },
    );
    service = new PnlService(
      pnlQuery,
      stockCostQuery,
      ledger,
      fakeOf<FinanceTodayService>({}, { today }),
      fakeOf<Clock>({}, { now: () => NOW }),
    );
  });

  it('takes cost, comps, waste and loss off revenue, then the expenses, and may go below zero', async () => {
    revenueByMonth.mockResolvedValue([{ month: '2026-11', revenue: '100.00' }]);
    costByBucket.mockResolvedValue({
      ...NO_COST,
      sold: { cost: '40.00', lines: 2 },
      comp: { cost: '30.00', lines: 1 },
      waste: { cost: '20.00', lines: 1 },
      loss: '25.50',
    });

    const { current } = await service.summary({ period: 'month', date: '2026-11-15' });

    expect(current.grossProfit).toBe('-15.50');
    expect(current.netProfit).toBe('-1015.50');
    expect(current.buckets).toEqual({ soldLines: 2, compLines: 1, wasteLines: 1, returnedLines: 0 });
  });

  it('adds manual and recurring amounts per category, largest first', async () => {
    manualTotals.mockResolvedValue([
      { month: '2026-11', categoryId: 'c-misc', categoryName: 'อื่นๆ', categoryDeleted: true, amount: '1200.00' },
      { month: '2026-11', categoryId: 'c-rent', categoryName: 'ค่าเช่า', categoryDeleted: false, amount: '50.00' },
    ]);

    const { current } = await service.summary({ period: 'month', date: '2026-11-15' });

    expect(current.expenses).toEqual({
      total: '2250.00',
      byCategory: [
        { categoryId: 'c-misc', name: 'อื่นๆ', deleted: true, amount: '1200.00' },
        { categoryId: 'c-rent', name: 'ค่าเช่า', deleted: false, amount: '1050.00' },
      ],
    });
  });

  it('adds other income to net profit, one line per kind largest first, and counts other sources as expenses', async () => {
    templatesStartedBy.mockResolvedValue([]);
    totalsByMonth.mockResolvedValue([
      { month: '2026-11', kind: 'ticket', amount: '900.00' },
      { month: '2026-11', kind: 'forfeited_deposit', amount: '500.00' },
      { month: '2026-11', kind: 'whole_bar_fee', amount: '5000.00' },
      { month: '2026-11', kind: 'whole_bar_fee', amount: '2000.00' },
    ]);
    sourcedTotals.mockResolvedValue([
      { month: '2026-11', categoryId: 'c-band', categoryName: 'ค่านักดนตรี (อีเวนต์)', categoryDeleted: false, amount: '3000.00' },
    ]);

    const { current } = await service.summary({ period: 'month', date: '2026-11-15' });

    expect(current.otherIncome).toEqual({
      total: '8400.00',
      lines: [
        { kind: 'whole_bar_fee', amount: '7000.00' },
        { kind: 'ticket', amount: '900.00' },
        { kind: 'forfeited_deposit', amount: '500.00' },
      ],
    });
    expect(current.expenses.total).toBe('3000.00');
    expect(current.netProfit).toBe('5400.00');
  });

  it('reads other sources only up to today, and not at all for a span that has not started', async () => {
    await service.summary({ period: 'month', date: TODAY });

    expect(sourcedTotals).toHaveBeenCalledWith({ first: '2026-12-01', last: TODAY });
    expect(totalsByMonth).toHaveBeenCalledWith({ from: '2026-12-01', to: TODAY });

    sourcedTotals.mockClear();
    totalsByMonth.mockClear();
    const tomorrow = await service.summary({ period: 'day', date: '2026-12-14' });

    expect(sourcedTotals).toHaveBeenCalledTimes(1);
    expect(sourcedTotals).toHaveBeenCalledWith({ first: '2026-12-07', last: '2026-12-07' });
    expect(totalsByMonth).toHaveBeenCalledWith({ from: '2026-12-07', to: '2026-12-07' });
    expect(tomorrow.current.otherIncome).toEqual({ total: '0.00', lines: [] });
  });

  it('charges no rent to a year that has not started', async () => {
    const result = await service.summary({ period: 'year', date: '2027-03-01' });

    expect(result.current.expenses.total).toBe('0.00');
    expect(result.previous.expenses.total).toBe('12000.00');
  });

  it('charges a running year rent up to this month only', async () => {
    today.mockResolvedValue('2027-06-15');

    const result = await service.summary({ period: 'year', date: '2027-01-01' });

    expect(result.current.expenses.total).toBe('6000.00');
    expect(result.months?.map((month) => month.netProfit)).toEqual([
      ...Array<string>(6).fill('-1000.00'),
      ...Array<string>(6).fill('0.00'),
    ]);
    // Last year up to 15 June: the same six months of rent.
    expect(result.previous.expenses.total).toBe('6000.00');
  });

  it('puts each month of a year against its own cost, and sums both years by month', async () => {
    costByBucket.mockImplementation(async (from) => ({
      ...NO_COST,
      sold: { cost: `${Number(from.slice(5, 7))}.00`, lines: 1 },
    }));
    templatesStartedBy.mockResolvedValue([]);
    today.mockResolvedValue('2027-03-20');

    const result = await service.summary({ period: 'year', date: '2027-01-01' });

    expect(result.months?.slice(0, 3).map((month) => month.grossProfit)).toEqual(['-1.00', '-2.00', '-3.00']);
    expect(result.current.costSold).toBe('78.00');
    expect(result.previous.costSold).toBe('6.00');
    expect(costByBucket).toHaveBeenCalledWith('2026-03-01', '2026-03-20', undefined);
  });

  it('cuts last week at the same time of day only while the day is running, and never charges rent', async () => {
    const running = await service.summary({ period: 'day', date: TODAY });

    expect(revenueByMonth).toHaveBeenCalledWith(
      { from: '2026-12-06', to: '2026-12-06' },
      new Date('2026-12-06T21:00:00+07:00'),
    );
    expect(running.current).not.toHaveProperty('netProfit');
    expect(templatesStartedBy).not.toHaveBeenCalled();

    revenueByMonth.mockClear();
    await service.summary({ period: 'day', date: '2026-12-01' });

    expect(revenueByMonth).toHaveBeenCalledWith({ from: '2026-11-24', to: '2026-11-24' }, undefined);
  });

  it('prices each item from its sold cost, with no cost for one without a recipe', async () => {
    itemSales.mockResolvedValue([
      { menuItemId: 'i-nuts', name: 'ถั่ว', quantity: 3, revenue: '240.00', hasRecipe: false },
      { menuItemId: 'i-ball', name: 'ไฮบอล', quantity: 3, revenue: '100.00', hasRecipe: true },
    ]);
    costByBucket.mockResolvedValue({
      ...NO_COST,
      soldByMenuItem: [
        { menuItemId: 'i-nuts', cost: '0.00', quantity: 3 },
        { menuItemId: 'i-ball', cost: '100.01', quantity: 3 },
      ],
    });

    const items = await service.items({ period: 'month', date: '2026-11-15' });

    expect(items.map((item) => [item.name, item.cost, item.profit, item.marginPct, item.costPerUnit])).toEqual([
      ['ไฮบอล', '100.01', '-0.01', '0.0', '33.34'],
      ['ถั่ว', null, null, null, null],
    ]);
  });
});
