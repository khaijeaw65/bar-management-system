import type { IManualExpenseRow, IMonthBounds, IRecurringExpense } from '../finance.types.js';

/** Read model behind GET /expenses. */
export abstract class IExpenseListQuery {
  /** Manual, not-deleted expenses dated inside the month. */
  public abstract manualInMonth(bounds: IMonthBounds): Promise<IManualExpenseRow[]>;
  /** Manual, not-deleted expenses of a category, every month. */
  public abstract manualOfCategory(categoryId: string): Promise<IManualExpenseRow[]>;
  public abstract manualById(id: string): Promise<IManualExpenseRow | null>;
  /** Templates that started by the month's last day, deleted categories included (they still count, R5). */
  public abstract templatesStartedBy(lastDay: string): Promise<IRecurringExpense[]>;
}
