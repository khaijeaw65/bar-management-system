import type { IContainerOpen, ILossMeasure, INewContainerOpen, IOpenInterval } from '../container-open.types.js';

/** container_open persistence (BRIEF-094). Every method joins the caller's transaction. */
export abstract class IContainerOpenRepository {
  public abstract findByClientKey(clientKey: string): Promise<IContainerOpen | null>;
  public abstract findById(id: string): Promise<IContainerOpen | null>;
  /** `FOR UPDATE`, taken after the item lock (P-4, P-7). */
  public abstract lockById(id: string): Promise<IContainerOpen | null>;
  /** The item's latest open with undone_at IS NULL, by opened_at DESC, id DESC (§3). */
  public abstract findLatestActive(inventoryItemId: string): Promise<IContainerOpen | null>;
  /** The item's latest open with undone_at IS NULL ordered before this one — the container it measured (P-1 replay). */
  public abstract findActiveBefore(open: IContainerOpen): Promise<IContainerOpen | null>;
  /** opened_at = statement_timestamp() of this INSERT; a clientKey clash throws ContainerOpenKeyTakenError (P-1, P-2). */
  public abstract insert(open: INewContainerOpen): Promise<IContainerOpen>;
  public abstract saveMeasure(id: string, measure: ILossMeasure): Promise<IContainerOpen>;
  /** Σ delta of usage / cancel / waste rows with created_at in (previous.opened_at, current.opened_at] (P-2). */
  public abstract sumIntervalDelta(interval: IOpenInterval): Promise<string>;
  /** BRIEF-096 P-8: Σ delta of `count` rows in the same interval. */
  public abstract sumIntervalCountDelta(interval: IOpenInterval): Promise<string>;
  /** clock_timestamp() − opened_at, read after the locks (P-4). */
  public abstract secondsSinceOpened(id: string): Promise<number>;
  /** undone_at = now() (P-4). */
  public abstract markUndone(id: string): Promise<IContainerOpen>;
}
