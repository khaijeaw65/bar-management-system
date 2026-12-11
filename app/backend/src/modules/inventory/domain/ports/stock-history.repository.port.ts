import type { IHistoryPageQuery, IHistoryRow } from '../stock-loss.types.js';

/** Stock ledger history (BRIEF-094 P-9): keyset pages by (created_at, id). */
export abstract class IStockHistoryRepository {
  public abstract exists(transactionId: string): Promise<boolean>;
  /** Rows strictly after the cursor row, newest first, `limit` rows at most. */
  public abstract page(query: IHistoryPageQuery): Promise<IHistoryRow[]>;
}
