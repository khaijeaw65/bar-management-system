import type { IEventWindow } from '../events.types.js';

/**
 * I-1 serialisation (BRIEF-100 P-6): one advisory lock per Bangkok calendar date the window touches,
 * taken in ascending order and held until the caller's transaction ends. Any two overlapping windows
 * share at least one date, so overlap checks under this lock never race — even before any whole-bar
 * row exists to lock.
 */
export abstract class IReservationNightLock {
  public abstract acquire(window: IEventWindow): Promise<void>;
}
