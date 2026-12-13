import type { OtherIncomeLine, PnlExpenseCategory, PnlFigures } from '@bar/contracts';
import { fromSatang, sumSatang, toSatang } from '../../../common/money.js';
import type { ICostByBucket } from '../../inventory/domain/stock-cost.types.js';
import type { IExpenseAmount, IFiguresInput, IOtherIncomeAmount } from './pnl.types.js';

const OTHER_INCOME_KINDS: ReadonlyArray<OtherIncomeLine['kind']> = ['whole_bar_fee', 'forfeited_deposit', 'ticket'];

/** Gross = revenue − cost sold − comps − waste − loss; net = gross + other income − expenses (R3). */
export function pnlFigures({ revenues, costs, expenses, otherIncomes }: IFiguresInput): Required<PnlFigures> {
  const revenue = sumSatang(revenues);
  const costSold = sumSatang(costs.map((cost) => cost.sold.cost));
  const comps = sumSatang(costs.map((cost) => cost.comp.cost));
  const waste = sumSatang(costs.map((cost) => cost.waste.cost));
  const loss = sumSatang(costs.map((cost) => cost.loss));
  const gross = [costSold, comps, waste, loss].reduce((left, cost) => left - toSatang(cost), toSatang(revenue));
  const byCategory = expensesByCategory(expenses);
  const expenseTotal = sumSatang(byCategory.map((category) => category.amount));
  const otherIncome = otherIncomeOf(otherIncomes);
  return {
    revenue,
    costSold,
    comps,
    waste,
    loss,
    grossProfit: fromSatang(gross),
    otherIncome,
    expenses: { total: expenseTotal, byCategory },
    netProfit: fromSatang(gross + toSatang(otherIncome.total) - toSatang(expenseTotal)),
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

// One line per kind above zero, largest first, ties by kind (BRIEF-149 P-4); the total is the sum of the lines.
function otherIncomeOf(amounts: IOtherIncomeAmount[]): PnlFigures['otherIncome'] {
  const lines = OTHER_INCOME_KINDS.map((kind) => ({
    kind,
    amount: sumSatang(amounts.filter((income) => income.kind === kind).map((income) => income.amount)),
  }))
    .filter((line) => toSatang(line.amount) > 0)
    .sort((left, right) => toSatang(right.amount) - toSatang(left.amount) || left.kind.localeCompare(right.kind));
  return { total: sumSatang(lines.map((line) => line.amount)), lines };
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
