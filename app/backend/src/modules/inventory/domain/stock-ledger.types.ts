/** Ledger row types written by orders, opens, adjustments (BRIEF-094 P-11), counts (BRIEF-096 P-10), and purchases (BRIEF-098 P-3). */
export type LedgerTxType = 'usage' | 'cancel' | 'waste' | 'loss' | 'adjustment' | 'count' | 'purchase';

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

/** One A/B stock line passed into StockReceiveService.receive (BRIEF-098 P-4). */
export interface IStockReceiveLine {
  inventoryItemId: string;
  qtyBase: string;
  unitCostBase: string;
}

/** Input to StockReceiveService.receive — joins the caller's transaction (BRIEF-098 P-4). */
export interface IStockReceiveInput {
  receiptId: string;
  actorId: string | null;
  lines: readonly IStockReceiveLine[];
}

/** Input to StockReceiveService.reverseReceive — joins the caller's transaction (BRIEF-104 P-4). */
export interface IStockReverseInput {
  receiptId: string;
  actorId: string | null;
}
