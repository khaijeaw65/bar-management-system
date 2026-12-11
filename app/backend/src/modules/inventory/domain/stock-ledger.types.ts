/** Ledger row types written by orders, opens, adjustments (BRIEF-094 P-11) and counts (BRIEF-096 P-10). */
export type LedgerTxType = 'usage' | 'cancel' | 'waste' | 'loss' | 'adjustment' | 'count';

/** One order line as placed (BRIEF-087 P-6, BRIEF-090 P-6): the id from save(), variant, menu item and quantity. */
export interface PlacedLine {
  orderItemId: string;
  variantId: string;
  menuItemId: string;
  quantity: number;
}

/** P-7: a void before the bar starts gives stock back (`cancel`); after that it is recorded as `waste`. */
export type ReturnMode = 'cancel' | 'waste';

/** One stock item whose quantity_on_hand moved in a committed transaction (BRIEF-090 P-7). */
export interface StockCrossing {
  inventoryItemId: string;
  name: string;
  before: string;
  after: string;
  lowStockThreshold: string | null;
  auto86Tracked: boolean;
  lowTracked: boolean;
}

/** Crossings carried out of void / 86 transactions for after-commit publishing (BRIEF-090 P-7). */
export interface StockChange {
  crossings: StockCrossing[];
}

/** What one order took, for the after-commit log and event publisher (BRIEF-087 P-10, BRIEF-090 P-7). */
export interface StockDeduction {
  orderId: string;
  deltas: Array<{ itemId: string; delta: string }>;
  crossings: StockCrossing[];
}
