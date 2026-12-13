import type { EventStatus } from '@bar/contracts';
import type {
  IEventFields,
  IEventRecord,
  IEventView,
  INewPrivateEvent,
  IEventWindow,
  ITicketCounts,
} from '../events.types.js';

export abstract class IEventRepository {
  /** Newest first (`starts_at DESC, id DESC`), at most 200. */
  public abstract list(status: EventStatus | undefined): Promise<IEventView[]>;
  public abstract findById(id: string): Promise<IEventView | null>;
  /** `SELECT … FOR UPDATE` on the event row (P-17). */
  public abstract lockById(id: string): Promise<IEventRecord | null>;
  public abstract insert(id: string, fields: IEventFields): Promise<void>;
  public abstract update(id: string, fields: IEventFields): Promise<void>;
  public abstract markPublished(id: string): Promise<void>;
  /** A `private`, `published` event for a whole-bar booking (BRIEF-103 P-4); returns its id. */
  public abstract insertPrivate(event: INewPrivateEvent): Promise<string>;
  /** `SELECT … FOR UPDATE` on the private event of a booking, if it has one (P-4 lock order). */
  public abstract lockByReservation(reservationId: string): Promise<IEventRecord | null>;
  public abstract moveTimes(id: string, window: IEventWindow): Promise<void>;
  public abstract markCancelled(id: string): Promise<void>;
  /** PS4: a confirmed (`booked` / `arrived`) whole-bar booking overlaps the window. */
  public abstract overlapsWholeBarBooking(window: IEventWindow): Promise<boolean>;
  /** Read after `lockById` in the same transaction, so a concurrent hold (which takes the same lock) is seen. */
  public abstract ticketCounts(eventId: string): Promise<ITicketCounts>;
}
