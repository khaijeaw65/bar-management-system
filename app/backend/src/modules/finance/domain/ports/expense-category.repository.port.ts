import type { IExpenseCategory, IExpenseCategoryPatch, ISoftDelete } from '../finance.types.js';

export abstract class IExpenseCategoryRepository {
  /** Categories not deleted, by sort order then name. */
  public abstract listLive(): Promise<IExpenseCategory[]>;
  /** A category not deleted, or null. */
  public abstract findLiveById(id: string): Promise<IExpenseCategory | null>;
  public abstract lockLiveById(id: string): Promise<IExpenseCategory | null>;
  /** Appends after the highest sort order over every row, deleted included. */
  public abstract insert(name: string): Promise<IExpenseCategory>;
  public abstract update(id: string, patch: IExpenseCategoryPatch): Promise<IExpenseCategory>;
  public abstract softDelete(input: ISoftDelete): Promise<void>;
}
