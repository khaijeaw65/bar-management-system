import type { IMonthOtherIncome, IPnlSpan } from '../pnl.types.js';

/** Income that is not order revenue, read from the events and ticketing tables (BRIEF-149 P-5). */
export abstract class IOtherIncomeQuery {
  /** Kept whole-bar fees, forfeited deposits and paid tickets on the business days of the span, per month and kind. */
  public abstract totalsByMonth(span: IPnlSpan): Promise<IMonthOtherIncome[]>;
}
