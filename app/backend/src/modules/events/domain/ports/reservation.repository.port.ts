import type {
  ILockedReservation,
  INewReservation,
  INewReservationRequest,
  IBookingWindow,
  IOverlapQuery,
  IOverlappingReservation,
  IReservationRange,
  IReservationRecord,
  IReservationUpdate,
  ISeatConfirmation,
  ISeatState,
} from '../reservations.types.js';

export abstract class IReservationRepository {
  /** `starts_at` in `[from, to)`, every status, ordered `starts_at, id`, at most 500 (P-4). */
  public abstract list(range: IReservationRange): Promise<IReservationRecord[]>;
  public abstract findById(id: string): Promise<IReservationRecord | null>;
  /** `SELECT … FOR UPDATE` on the reservation row (P-11). */
  public abstract lockById(id: string): Promise<ILockedReservation | null>;
  /** The `table_seat` rows among these ids (P-10a); missing ids are simply absent. */
  public abstract findSeats(ids: string[]): Promise<ISeatState[]>;
  /** Writes a `booked` row from staff (P-1) and its seats; returns the new id. */
  public abstract insert(reservation: INewReservation): Promise<string>;
  /** Writes a `requested` row from a guest (BRIEF-101 P-1), no seats; returns the new id. */
  public abstract insertRequest(request: INewReservationRequest): Promise<string>;
  /** `requested` → `booked` with its seats and release time (BRIEF-103 P-1). */
  public abstract confirmSeats(confirmation: ISeatConfirmation): Promise<void>;
  /** `requested` → `booked` for a whole bar (BRIEF-103 P-1). */
  public abstract markBookedWholeBar(id: string): Promise<void>;
  /** `requested` → `declined`; the phone and its purge date stay (BRIEF-103 P-1). */
  public abstract markDeclined(id: string): Promise<void>;
  public abstract update(change: IReservationUpdate): Promise<void>;
  public abstract saveReleaseAt(id: string, releaseAt: Date): Promise<void>;
  public abstract markCancelled(id: string): Promise<void>;
  public abstract markArrived(id: string, visitId: string): Promise<void>;
  /** P-5: a `booked` / `arrived` whole bar overlaps the window. */
  public abstract overlapsWholeBar(window: IBookingWindow): Promise<boolean>;
  /** P-5: every `booked` / `arrived` booking (any scope) overlapping the window, ordered `starts_at, id`. */
  public abstract findOverlapping(query: IOverlapQuery): Promise<IOverlappingReservation[]>;
  /** I-3 (BRIEF-101 P-7): ids with a phone past `phone_purge_at`, ordered by id, at most `limit`. */
  public abstract findPhonesDueForPurge(limit: number): Promise<string[]>;
  /** Sets `guest_phone` NULL on these rows through `save()`; returns how many rows it found. */
  public abstract clearPhones(ids: string[]): Promise<number>;
  /** P-5: a `published` ticketed event overlaps the window. */
  public abstract overlapsPublishedTicketedEvent(window: IBookingWindow): Promise<boolean>;
}
