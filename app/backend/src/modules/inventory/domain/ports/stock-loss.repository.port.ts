import type {
  IExplanationRow,
  IItemLossQuery,
  ILossItem,
  ILossListQuery,
  ILossOpenRow,
  ILossOverrideRow,
  INewExplanation,
  IStockLossRow,
  IVenueLossRules,
} from '../stock-loss.types.js';

/** Loss reads and explanations (BRIEF-094 P-6, P-7, P-13). Every method joins the caller's transaction. */
export abstract class IStockLossRepository {
  /** null when no venue row exists. */
  public abstract readVenueRules(): Promise<IVenueLossRules | null>;
  /** Active measured opens in the window, per item, sorted by value desc then name, at most 500 (P-6). */
  public abstract listLoss(query: ILossListQuery): Promise<IStockLossRow[]>;
  public abstract findLossItem(inventoryItemId: string): Promise<ILossItem | null>;
  /** Active measured opens of the item in the window, newest first, at most 200 (P-6). */
  public abstract listItemOpens(query: IItemLossQuery): Promise<ILossOpenRow[]>;
  public abstract listExplanations(openIds: readonly string[]): Promise<IExplanationRow[]>;
  /** Overrides with resolved_by_type 'container_open' and resolved_by_id in these opens (P-6). */
  public abstract listResolvedOverrides(openIds: readonly string[]): Promise<ILossOverrideRow[]>;
  /** BRIEF-096 P-9: the item's overrides with resolved_by_type 'count' whose count was confirmed in the window. */
  public abstract listCountResolvedOverrides(query: IItemLossQuery): Promise<ILossOverrideRow[]>;
  public abstract sumExplained(openId: string): Promise<string>;
  public abstract insertExplanation(row: INewExplanation): Promise<IExplanationRow>;
}
