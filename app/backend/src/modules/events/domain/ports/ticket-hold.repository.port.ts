import type { INewTicketHold, IPhoneUseQuery, ITicketHold } from '../tickets.types.js';

export abstract class ITicketHoldRepository {
  /** Seats of the phone's `paid` holds plus its `held` holds not yet expired at `now` (P-3.4). */
  public abstract phoneUse(query: IPhoneUseQuery): Promise<number>;
  public abstract insert(hold: INewTicketHold): Promise<ITicketHold>;
  /** Ids of holds whose buyer phone is past `phone_purge_at` (P-5), at most `limit`. */
  public abstract findPhonesDueForPurge(limit: number): Promise<string[]>;
  /** Clears `buyer_phone` with `save()` (AuditSubscriber); returns how many rows it cleared. */
  public abstract clearPhones(ids: string[]): Promise<number>;
}
