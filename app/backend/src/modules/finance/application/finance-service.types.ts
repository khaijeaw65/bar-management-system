import type { IManualExpenseRow, IRecurringExpense, ISourcedExpenseRow } from '../domain/finance.types.js';

/** A delete request: the target row, the PIN typed in, and who is asking. */
export interface IFinanceDelete {
  id: string;
  pin: string;
  callerId: string;
}

/** The staff member whose PIN allowed a delete, and when it was allowed. */
export interface IFinanceApproval {
  approvedBy: string;
  approvedAt: Date;
}

/** Everything one month of the expense list is built from (PS6). */
export interface IMonthExpenseSources {
  manual: IManualExpenseRow[];
  /** Only the templates that count in the month. */
  templates: IRecurringExpense[];
  sourced: ISourcedExpenseRow[];
}
