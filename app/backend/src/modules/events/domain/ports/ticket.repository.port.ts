import type {
  IDoorTicket,
  IETicketPurchase,
  INewTicket,
  IOtherEvent,
  ITicketCheckInRecord,
  ITicketCounts,
  ITicketRecord,
  ITicketSearchFilter,
  ITicketSearchRow,
  ITicketTokenRotation,
} from '../tickets.types.js';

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
  /** BRIEF-143 P-2: the ticket of this event with this code, with its hold's buyer and qty, or null. */
  public abstract findDoorTicket(eventId: string, shortCode: string): Promise<IDoorTicket | null>;
  /** BRIEF-151 P-2: the other event with the latest `starts_at` holding a ticket with this code, or null. */
  public abstract findOtherEvent(eventId: string, shortCode: string): Promise<IOtherEvent | null>;
  /** BRIEF-143 P-2 (I-1): the only write — sets the check-in when still unused; null when another call got there first. */
  public abstract markCheckedIn(ticketId: string, staffId: string): Promise<Date | null>;
  /** BRIEF-143 P-2: the stored check-in time and the checking staff's name (null when that staff row is gone). */
  public abstract findCheckIn(ticketId: string): Promise<ITicketCheckInRecord>;
  /** BRIEF-143 P-4 / Q9: the event exists and ended less than 12 h ago (or has not ended). */
  public abstract isWithinDoorWindow(eventId: string): Promise<boolean>;
  /** BRIEF-151 P-1: tickets of the event, and how many are checked in. */
  public abstract doorSummary(eventId: string): Promise<ITicketCounts>;
  /** BRIEF-143 P-4: at most 50 rows, by buyer name then code. */
  public abstract search(filter: ITicketSearchFilter): Promise<ITicketSearchRow[]>;
}
