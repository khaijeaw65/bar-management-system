import type { ReservationPaymentKind } from '@bar/contracts';
import type {
  INewReservationPayment,
  IReservationPaymentForPay,
  IReservationPaymentRecord,
} from '../reservations.types.js';

export abstract class IReservationPaymentRepository {
  /** One `pending` / `promptpay` row (DR-039 step 1); `UNIQUE (reservation_id, kind)` backs the once-only confirm. */
  public abstract insertPending(payment: INewReservationPayment): Promise<void>;
  /** Unlocked read of the booking status + its payment row of `kind`, for the outside-tx slip pre-check (BRIEF-105 P-3). */
  public abstract findForPay(
    reservationId: string,
    kind: ReservationPaymentKind,
  ): Promise<IReservationPaymentForPay | null>;
  /** `SELECT … FOR UPDATE` on the payment row for `(reservationId, kind)` (BRIEF-105 P-2…P-5). */
  public abstract lockByReservationKind(
    reservationId: string,
    kind: ReservationPaymentKind,
  ): Promise<IReservationPaymentRecord | null>;
  /** Persists changes via entity `save()` (NEST-50, never `update()`) so `AuditSubscriber` captures them. */
  public abstract save(record: IReservationPaymentRecord): Promise<IReservationPaymentRecord>;
}
