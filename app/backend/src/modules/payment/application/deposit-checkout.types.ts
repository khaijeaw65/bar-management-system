import type { IVisitDepositRecord, NewPayment, PaymentRecord } from '../domain/payment.types.js';
import type { BillSnapshot, CreatePaymentInput } from './payment.types.js';

/** A checkout on a visit whose booking deposit is `paid` and locked (BRIEF-109 P-2). */
export interface IDepositCheckoutInput {
  request: CreatePaymentInput;
  snapshot: BillSnapshot;
  deposit: IVisitDepositRecord;
}

/** Deposit < bill: `rest` is part 2, built by the normal checkout path (DR-053 step 1). */
export interface IHeldCheckoutInput extends IDepositCheckoutInput {
  rest: NewPayment;
}

/** Where a new part sits in its attempt. */
export interface IAttemptSlot {
  attemptId: string;
  partNo: number;
  partCount: number;
  amount: string;
}

/** A part locked with its whole attempt; `held` / `deposit` are set when the attempt carries a deposit (P-3). */
export interface IPaymentPair {
  target: PaymentRecord;
  held: PaymentRecord | null;
  deposit: IVisitDepositRecord | null;
}

export interface IAppliedDeposit {
  paymentId: string;
  changeSatang: number;
}

export type ReleaseReason = 'staff_cancel' | 'guest_cancel' | 'expired';
