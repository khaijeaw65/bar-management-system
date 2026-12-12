import type {
  ICountLedgerRow,
  ICountLineInput,
  ICountedLine,
  IDraftLine,
  IFrozenQty,
  IStockCount,
  IVarianceLine,
} from '../stock-count.types.js';

/** stock_count persistence (BRIEF-096). Every method joins the caller's transaction. */
export abstract class IStockCountRepository {
  /** P-3: the one count lock, taken first by every count write. */
  public abstract lockCounts(): Promise<void>;
  /** P-3: the count with status draft or submitted (at most one exists). */
  public abstract findCurrent(): Promise<IStockCount | null>;
  /** `FOR UPDATE` (P-6: after the advisory lock, before any item lock). */
  public abstract lockById(id: string): Promise<IStockCount | null>;
  public abstract createDraft(countedBy: string): Promise<IStockCount>;
  /** P-1: delete + insert, so the draft holds exactly this line set. */
  public abstract replaceLines(countId: string, lines: readonly ICountLineInput[]): Promise<void>;
  /** P-1: ids that are unknown, archived or category C (countable = A / B and active). */
  public abstract findUncountable(itemIds: readonly string[]): Promise<string[]>;
  /** Lines ordered by item name, then id. */
  public abstract findDraftLines(countId: string): Promise<IDraftLine[]>;
  /** Lines with counted_qty not null, ordered by item id. */
  public abstract findCountedLines(countId: string): Promise<ICountedLine[]>;
  public abstract freezeSystemQty(countId: string, frozen: readonly IFrozenQty[]): Promise<void>;
  /** status 'submitted', submitted_at = now(). */
  public abstract markSubmitted(id: string): Promise<IStockCount>;
  /** status 'confirmed', confirmed_by, confirmed_at = now(). */
  public abstract markConfirmed(id: string, confirmedBy: string): Promise<IStockCount>;
  /** P-4: counted lines with the frozen system qty and the item's live average cost, ordered by name. */
  public abstract findVarianceLines(countId: string): Promise<IVarianceLine[]>;
  /** P-5: this count's `count` ledger rows. */
  public abstract findLedgerRows(countId: string): Promise<ICountLedgerRow[]>;
}
