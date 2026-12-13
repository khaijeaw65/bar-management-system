import type {
  ITicketBuyer,
  ITicketCounts,
  ITicketHoldSummary,
  ITicketPriceGroup,
  ITicketReportEvent,
} from '../tickets.types.js';

/** The owner's ticket report reads (ticketing T④, BRIEF-143 P-5) — raw SQL, read-only. */
export abstract class ITicketReportQueries {
  /** A ticketed event of any status, or null (unknown, open or private). */
  public abstract findTicketedEvent(id: string): Promise<ITicketReportEvent | null>;
  public abstract ticketCounts(eventId: string): Promise<ITicketCounts>;
  public abstract holdSummary(eventId: string): Promise<ITicketHoldSummary>;
  /** Paid seats per unit price, ascending. */
  public abstract revenueByPrice(eventId: string): Promise<ITicketPriceGroup[]>;
  /** Paid holds, `paid_at` desc; at most `limit` rows. */
  public abstract buyers(eventId: string, limit: number): Promise<ITicketBuyer[]>;
}
