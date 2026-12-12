import type { IRestockRequestInput } from '../restock-request.types.js';

/** Restock request port (BRIEF-098 P-5, BRIEF-128 P-3). Runs inside the caller's transaction. */
export abstract class IRestockRequestRepository {
  /** Marks every pending / acknowledged request for these items as fulfilled via one find + one save (NEST-50/51). */
  public abstract fulfilOpenFor(itemIds: readonly string[]): Promise<void>;
  /** `FOR KEY SHARE` on the active items among these ids, in id order (P-9); returns the locked ids in id order. */
  public abstract lockActiveItems(itemIds: readonly string[]): Promise<string[]>;
  /** Ids among these items that have a pending / acknowledged request. */
  public abstract findOpenItemIds(itemIds: readonly string[]): Promise<string[]>;
  /** Inserts one `pending` row per item, in the given order, with one save (NEST-50/51). */
  public abstract insertPending(requests: IRestockRequestInput): Promise<void>;
}
