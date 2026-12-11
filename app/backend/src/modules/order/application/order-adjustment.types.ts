import type { StockChange } from '../../inventory/domain/stock-ledger.types.js';

export interface AdjustmentOutcome {
  orderId: string;
  ticketId: string;
  visitId: string;
  ticketCancelled: boolean;
  adjustedAt: Date;
  stockChange: StockChange;
}
