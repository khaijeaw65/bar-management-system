/** Restock request port (BRIEF-098 P-5). Runs inside the caller's transaction. */
export abstract class IRestockRequestRepository {
  /** Marks every pending / acknowledged request for these items as fulfilled via one find + one save (NEST-50/51). */
  public abstract fulfilOpenFor(itemIds: readonly string[]): Promise<void>;
}
