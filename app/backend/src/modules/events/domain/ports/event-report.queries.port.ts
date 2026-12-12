import type { EventStatus } from '@bar/contracts';
import type { IEventWindow } from '../events.types.js';

export interface IReportEvent extends IEventWindow {
  id: string;
  status: EventStatus;
  performerFee: string | null;
}

/** The event window moved back `weeksBack` × 7 days (Bangkok has no DST), newest first (BRIEF-109 P-7). */
export interface IBaselineCandidate {
  weeksBack: number;
  movedStart: Date;
  /** Another published event overlaps the moved window. */
  hasEvent: boolean;
  /** The moved start is before the first completed payment, or nothing was ever paid. */
  beforeFirstSale: boolean;
  revenue: string;
}

/** Read-only SQL for the event night report (E⑧). */
export abstract class IEventReportQueries {
  public abstract findEvent(id: string): Promise<IReportEvent | null>;
  /** Completed payments with `paid_at` in `[startsAt, endsAt)` — the reports revenue rule. */
  public abstract revenue(window: IEventWindow): Promise<string>;
  /** Candidates 1…8 weeks back, newest first. */
  public abstract baselineCandidates(event: IReportEvent): Promise<IBaselineCandidate[]>;
  /** Live visits opened from 12 h before the start until the end. */
  public abstract openBills(window: IEventWindow): Promise<number>;
}
