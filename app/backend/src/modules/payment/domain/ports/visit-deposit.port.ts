import type { IVisitDepositRecord } from '../payment.types.js';

/**
 * The booking deposit of a visit, read and applied by checkout (BRIEF-109 P-4). Owned by payments so the
 * module needs no import of events (no `forwardRef`); the adapter reads `reservation_payment` with raw SQL.
 */
export abstract class IVisitDeposit {
  /** No lock; only a `paid` or `applied` deposit above ฿0. */
  public abstract findForVisit(visitId: string): Promise<IVisitDepositRecord | null>;
  /** `FOR UPDATE OF reservation_payment`; every deposit row of the visit, any status. */
  public abstract lockForVisit(visitId: string): Promise<IVisitDepositRecord[]>;
  public abstract lockById(id: string): Promise<IVisitDepositRecord | null>;
  /** `paid → applied`; anything else → 409 INVALID_STATE_TRANSITION. */
  public abstract markApplied(id: string): Promise<void>;
}
