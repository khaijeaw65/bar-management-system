import type { INewReservationPayment } from '../reservations.types.js';

export abstract class IReservationPaymentRepository {
  /** One `pending` / `promptpay` row (DR-039 step 1); `UNIQUE (reservation_id, kind)` backs the once-only confirm. */
  public abstract insertPending(payment: INewReservationPayment): Promise<void>;
}
