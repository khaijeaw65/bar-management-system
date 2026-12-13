import type { PnlPeriod } from '@bar/contracts';
import type { ICostByBucket } from '../../inventory/domain/stock-cost.types.js';
import type { IMonthExpense, IMonthOtherIncome, IMonthRevenue, IPnlSpan } from '../domain/pnl.types.js';

/** What to read for one side of the comparison. */
export interface ILedgerRead {
  period: PnlPeriod;
  span: IPnlSpan;
  /** One cost read per entry: the months of a year, otherwise the whole span. */
  costSpans: IPnlSpan[];
  today: string;
  linesBefore?: Date;
}

export interface ILedger {
  revenue: IMonthRevenue[];
  costs: ICostByBucket[];
  expenses: IMonthExpense[];
  otherIncome: IMonthOtherIncome[];
}
