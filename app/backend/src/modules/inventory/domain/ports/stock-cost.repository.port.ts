import type { ICostRange, ILineCostRow } from '../stock-cost.types.js';

/** Read side of the frozen cost on stock deductions (expenses-pnl F2, F3). */
export abstract class IStockCostRepository {
  public abstract lineCosts(range: ICostRange): Promise<ILineCostRow[]>;
  /** Cost of stock-check rows (loss, count shortfall, manual removal) booked on the range's business days. */
  public abstract lossCost(range: ICostRange): Promise<string>;
}
