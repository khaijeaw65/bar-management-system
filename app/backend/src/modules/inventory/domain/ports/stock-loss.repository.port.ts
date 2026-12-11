import type { IVenueLossRules } from '../stock-loss.types.js';

/** Loss reads and explanations (BRIEF-094 P-6, P-7, P-13). Every method joins the caller's transaction. */
export abstract class IStockLossRepository {
  /** null when no venue row exists. */
  public abstract readVenueRules(): Promise<IVenueLossRules | null>;
}
