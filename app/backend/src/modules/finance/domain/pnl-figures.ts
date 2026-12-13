import type { PnlExpenseCategory, PnlFigures } from '@bar/contracts';
import { fromSatang, sumSatang, toSatang } from '../../../common/money.js';
import type { ICostByBucket } from '../../inventory/domain/stock-cost.types.js';
import type { IExpenseAmount, IFiguresInput } from './pnl.types.js';

/** Gross = revenue − cost sold − comps − waste − loss; net = gross + other income − expenses (R3). */
export function pnlFigures({ revenues, costs, expenses }: IFiguresInput): Required<PnlFigures> {
  const revenue = sumSatang(revenues);
  const costSold = sumSatang(costs.map((cost) => cost.sold.cost));
  const comps = sumSatang(costs.map((cost) => cost.comp.cost));
  const waste = sumSatang(costs.map((cost) => cost.waste.cost));
  const loss = sumSatang(costs.map((cost) => cost.loss));
  const gross = [costSold, comps, waste, loss].reduce((left, cost) => left - toSatang(cost), toSatang(revenue));
  const byCategory = expensesByCategory(expenses);
  const expenseTotal = sumSatang(byCategory.map((category) => category.amount));
  return {
    revenue,
    costSold,
    comps,
    waste,
    loss,
    grossProfit: fromSatang(gross),
    // No other-income source exists yet (F③), so net profit takes nothing from it.
    otherIncome: { total: '0.00', lines: [] },
    expenses: { total: expenseTotal, byCategory },
    netProfit: fromSatang(gross - toSatang(expenseTotal)),
    buckets: bucketLines(costs),
    linesWithoutCost: costs.reduce((sum, cost) => sum + cost.linesWithoutCost, 0),
  };
}

/** A day shows no net profit: monthly costs are not prorated. */
export function dayFigures(figures: Required<PnlFigures>): PnlFigures {
  const { netProfit: _netProfit, ...day } = figures;
  return day;
}

function bucketLines(costs: ICostByBucket[]): PnlFigures['buckets'] {
  const total = (lines: (cost: ICostByBucket) => number) => costs.reduce((sum, cost) => sum + lines(cost), 0);
  return {
    soldLines: total((cost) => cost.sold.lines),
    compLines: total((cost) => cost.comp.lines),
    wasteLines: total((cost) => cost.waste.lines),
    returnedLines: total((cost) => cost.returned.lines),
  };
}

// Largest first, then name (P-10). Manual and recurring amounts of one category are one line.
function expensesByCategory(expenses: IExpenseAmount[]): PnlExpenseCategory[] {
  const categories = new Map<string, PnlExpenseCategory>();
  for (const expense of expenses) {
    const before = categories.get(expense.categoryId);
    categories.set(expense.categoryId, {
      categoryId: expense.categoryId,
      name: expense.categoryName,
      deleted: expense.categoryDeleted,
      amount: before ? sumSatang([before.amount, expense.amount]) : sumSatang([expense.amount]),
    });
  }
  return [...categories.values()].sort(
    (left, right) => toSatang(right.amount) - toSatang(left.amount) || left.name.localeCompare(right.name, 'th'),
  );
}
