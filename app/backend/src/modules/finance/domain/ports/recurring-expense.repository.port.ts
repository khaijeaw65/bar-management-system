import type { IRecurringExpense, IRecurringExpenseFilter, IRecurringExpenseWrite } from '../finance.types.js';

export abstract class IRecurringExpenseRepository {
  /** Templates of categories not deleted, by active_from desc then name. */
  public abstract listLive(filter: IRecurringExpenseFilter): Promise<IRecurringExpense[]>;
  public abstract findById(id: string): Promise<IRecurringExpense | null>;
  public abstract lockById(id: string): Promise<IRecurringExpense | null>;
  /** Inserts an open template; returns its id. */
  public abstract insert(input: IRecurringExpenseWrite): Promise<string>;
  public abstract end(id: string, activeUntil: string): Promise<void>;
  /** Ends every open template of a category on the given date (category delete, R5). */
  public abstract endOpenOfCategory(categoryId: string, activeUntil: string): Promise<void>;
}
