import type {
  IHoldPaidRecord,
  IHoldSlipRecord,
  ILockedSlipHold,
  INewTicketHold,
  IPhoneUseQuery,
  ISlipHold,
  ITicketHold,
} from '../tickets.types.js';

export abstract class ITicketHoldRepository {
  /** Seats of the phone's `paid` holds plus its `held` holds not yet expired at `now` (P-3.4). */
  public abstract phoneUse(query: IPhoneUseQuery): Promise<number>;
  public abstract insert(hold: INewTicketHold): Promise<ITicketHold>;
  /** Ids of holds whose buyer phone is past `phone_purge_at` (P-5), at most `limit`. */
  public abstract findPhonesDueForPurge(limit: number): Promise<string[]>;
  /** Clears `buyer_phone` with `save()` (AuditSubscriber); returns how many rows it cleared. */
  public abstract clearPhones(ids: string[]): Promise<number>;
  /** No lock: the slip path's first read, before EasySlip (BRIEF-142 P-2). */
  public abstract findSlipHold(id: string): Promise<ISlipHold | null>;
  /** `SELECT … FOR UPDATE`, called after the event row lock; `isExpired` is judged at that moment (P-3.2, P-3.4). */
  public abstract lockHold(id: string): Promise<ILockedSlipHold | null>;
  /** `save()`: `paid` with the slip and the paid time (P-3.6). */
  public abstract savePaid(record: IHoldPaidRecord): Promise<void>;
  /** `save()`: `rejected` with the slip, no paid time (P-3.4). */
  public abstract saveRejected(record: IHoldSlipRecord): Promise<void>;
}
