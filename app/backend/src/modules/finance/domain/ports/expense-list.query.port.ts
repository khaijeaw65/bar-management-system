import type { IManualExpenseRow, IMonthBounds, IRecurringExpense } from '../finance.types.js';
import type { IMonthExpense } from '../pnl.types.js';

/** Read model behind GET /expenses. */
export abstract class IExpenseListQuery {
  /** Manual, not-deleted expenses dated inside the month. */
  public abstract manualInMonth(bounds: IMonthBounds): Promise<IManualExpenseRow[]>;
  /** Manual, not-deleted expenses of a category, every month. */
  public abstract manualOfCategory(categoryId: string): Promise<IManualExpenseRow[]>;
  public abstract manualById(id: string): Promise<IManualExpenseRow | null>;
  /** Manual, not-deleted expenses between the two days, summed per month and category. No row limit (P-7). */
  public abstract manualTotals(bounds: IMonthBounds): Promise<IMonthExpense[]>;
  /**
   * Templates running on some day of `firstDay`…`lastDay`: started by the last, not ended before the first.
   * Deleted categories included (they still count, R5).
   */
  public abstract templatesStartedBy(lastDay: string, firstDay: string): Promise<IRecurringExpense[]>;
}
