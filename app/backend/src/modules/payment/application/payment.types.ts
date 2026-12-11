import type {
  Bill,
  CheckoutRefund,
  ManualConfirmReason,
  Payment,
  PaymentMethod,
  VisitDeposit,
} from '@bar/contracts';
import type { VenuePaymentAccount } from '../../venue/domain/venue.repository.js';
import type { SlipCheck } from '../domain/ports/slip-verifier.port.js';

export interface CreatePaymentInput {
  visitId: string;
  method: PaymentMethod;
  /** Set when a guest phone creates the payment (BRIEF-052). */
  guestSessionId?: string;
  /** Change for a deposit larger than the bill, as the cashier saw it (BRIEF-109 P-2). */
  refund?: CheckoutRefund;
  /** The deposit the POS showed; never decides the amount (BRIEF-109 P-2). */
  reservationPaymentId?: string;
}

export interface MarkPaidInput {
  paymentId: string;
  via: 'manual' | 'cash';
  reason: ManualConfirmReason | null;
  note: string | null;
}

export interface VerifySlipInput {
  paymentId: string;
  slip: SlipCheck;
}

export interface BillSnapshot {
  bill: Bill;
  uncoveredOrderIds: string[];
  /** Display only — checkout decides from the locked deposit row (BRIEF-109 P-2). */
  deposit: VisitDeposit | null;
}

export interface PaymentExpiryJob {
  paymentId: string;
}

export const PAYMENT_EXPIRY_QUEUE = 'payment-expiry';

export interface IDraftContext {
  now: Date;
  ttlSeconds: number;
  account: VenuePaymentAccount;
}

/** The part an action changed, plus the held deposit part that moved with it (DR-053). */
export interface ISettledPayment {
  payment: Payment;
  held: Payment | null;
}
