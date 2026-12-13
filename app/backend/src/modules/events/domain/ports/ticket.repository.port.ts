import type { IETicketPurchase, INewTicket, ITicketRecord, ITicketTokenRotation } from '../tickets.types.js';

/** `ticket` rows (ticketing T③, BRIEF-142). No audit columns on this table, so no entity — raw SQL in the caller's transaction. */
export abstract class ITicketRepository {
  /** Which of `codes` the event already uses (P-3.7). */
  public abstract existingCodes(eventId: string, codes: string[]): Promise<string[]>;
  public abstract insertTickets(tickets: INewTicket[]): Promise<void>;
  /** Every ticket of the hold, by `short_code`. */
  public abstract ticketsOfHold(holdId: string): Promise<ITicketRecord[]>;
  /** P-4: one statement for every ticket of the hold. */
  public abstract rotateTokens(rotations: ITicketTokenRotation[]): Promise<void>;
  /** P-5: the purchase of the ticket whose `code_hash` matches, or null. */
  public abstract findPurchaseByTokenHash(codeHash: string): Promise<IETicketPurchase | null>;
}
