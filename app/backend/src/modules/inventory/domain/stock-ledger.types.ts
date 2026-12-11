/** One order line as placed (BRIEF-087 P-6): the id from save(), the variant and how many. */
export interface PlacedLine {
  orderItemId: string;
  variantId: string;
  quantity: number;
}

/** P-7: a void before the bar starts gives stock back (`cancel`); after that it is recorded as `waste`. */
export type ReturnMode = 'cancel' | 'waste';

/** What one order took, for the after-commit log (P-10). Deltas are 3-decimal strings, negative = taken. */
export interface StockDeduction {
  orderId: string;
  deltas: Array<{ itemId: string; delta: string }>;
}
