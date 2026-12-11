import type { IReservedVisit } from '../reservations.types.js';

/**
 * The venue module's visit opening, as booking arrive needs it (BRIEF-100 P-8).
 * Bound to VisitService through VisitOpenerAdapter in events.module.ts.
 */
export abstract class IVisitOpener {
  /** Joins the caller's transaction; 409 SEAT_IN_USE when the seat already has a live visit. Returns the visit id. */
  public abstract openReserved(visit: IReservedVisit): Promise<string>;
  /** After commit: tells the POS the seat is occupied. */
  public abstract announceOpened(tableSeatId: string, visitId: string): Promise<void>;
}
