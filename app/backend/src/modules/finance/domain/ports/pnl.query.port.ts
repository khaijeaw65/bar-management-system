import type { IItemSale, IMonthRevenue, IPnlSpan } from '../pnl.types.js';

/** Revenue side of the P&L: order lines that are neither voided nor comped, by business day of placement (F6). */
export abstract class IPnlQuery {
  /** `linesBefore` leaves out lines placed from that instant on. */
  public abstract revenueByMonth(span: IPnlSpan, linesBefore?: Date): Promise<IMonthRevenue[]>;
  /** One row per menu item with a sold line in the span; charge items never. */
  public abstract itemSales(span: IPnlSpan): Promise<IItemSale[]>;
}
