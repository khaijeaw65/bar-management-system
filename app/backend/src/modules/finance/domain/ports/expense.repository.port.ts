import type { IExpense, IExpenseWrite, ISoftDelete } from '../finance.types.js';

export abstract class IExpenseRepository {
  /** An expense not deleted, or null. */
  public abstract lockLiveById(id: string): Promise<IExpense | null>;
  public abstract findLiveById(id: string): Promise<IExpense | null>;
  /** Inserts a manual expense; returns its id. */
  public abstract insertManual(input: IExpenseWrite): Promise<string>;
  public abstract update(id: string, input: IExpenseWrite): Promise<void>;
  public abstract softDelete(input: ISoftDelete): Promise<void>;
}
