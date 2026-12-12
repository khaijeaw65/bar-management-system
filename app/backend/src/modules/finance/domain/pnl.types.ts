import type { ICostByBucket } from '../../inventory/domain/stock-cost.types.js';

/** Business dates, both inclusive. */
export interface IPnlSpan {
  from: string;
  to: string;
}

export interface IMonthRevenue {
  month: string;
  revenue: string;
}

/** One menu item's sold lines in a period; charge items are never read. */
export interface IItemSale {
  menuItemId: string;
  name: string;
  quantity: number;
  revenue: string;
  hasRecipe: boolean;
}

export interface IExpenseAmount {
  categoryId: string;
  categoryName: string;
  categoryDeleted: boolean;
  amount: string;
}

/** An expense amount inside one calendar month (`YYYY-MM`). */
export interface IMonthExpense extends IExpenseAmount {
  month: string;
}

export interface IFiguresInput {
  revenues: string[];
  costs: ICostByBucket[];
  expenses: IExpenseAmount[];
}
