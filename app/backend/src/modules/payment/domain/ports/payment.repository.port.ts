import type {
  INewPaymentRefund,
  IPaidPaymentRecord,
  NewPayment,
  PaymentRecord,
  TodayPaymentRecord,
} from '../payment.types.js';

export abstract class PaymentRepository {
  public abstract insert(payment: NewPayment, orderIds: readonly string[]): Promise<PaymentRecord>;
  /** Locks every part of the attempt, part 2 before part 1 (BRIEF-109 P-3); returns them by part_no. */
  public abstract lockAttemptParts(attemptId: string): Promise<PaymentRecord[]>;
  public abstract listAttempt(attemptId: string): Promise<PaymentRecord[]>;
  public abstract insertRefund(refund: INewPaymentRefund): Promise<void>;
  public abstract save(payment: PaymentRecord): Promise<PaymentRecord>;
  public abstract findById(id: string): Promise<PaymentRecord | null>;
  public abstract findPendingByVisit(visitId: string): Promise<PaymentRecord | null>;
  public abstract hasPending(): Promise<boolean>;
  public abstract listByVisit(visitId: string): Promise<PaymentRecord[]>;
  public abstract coveredOrderIds(visitId: string): Promise<string[]>;
  public abstract pendingVisitIds(visitIds: readonly string[]): Promise<string[]>;
  public abstract findToday(from: Date, to: Date): Promise<TodayPaymentRecord[]>;
  /** Rows with `paid_at` in [from, toExclusive), any status, oldest first. */
  public abstract findPaidBetween(from: Date, toExclusive: Date): Promise<IPaidPaymentRecord[]>;
}
