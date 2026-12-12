import type {
  PaymentConfirmedVia,
  PaymentMethod,
  PaymentStatus,
  PaymentStatusReason,
} from '@bar/contracts';

export interface PaymentRecord {
  id: string;
  attemptId: string;
  visitId: string;
  partNo: number;
  partCount: number;
  amount: string;
  method: PaymentMethod;
  status: PaymentStatus;
  confirmedVia: PaymentConfirmedVia | null;
  slipTransRef: string | null;
  slipAmount: string | null;
  statusReason: PaymentStatusReason | null;
  statusNote: string | null;
  qrPayload: string | null;
  expiresAt: Date | null;
  paidAt: Date | null;
  /** NULL = staff created; set = the guest phone that created it (BRIEF-052). */
  guestSessionId: string | null;
  /** Set on the part that carries a booking deposit (BRIEF-109). */
  reservationPaymentId: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
}

export interface NewPayment {
  visitId: string;
  attemptId: string;
  partNo: number;
  partCount: number;
  amount: string;
  method: PaymentMethod;
  status: PaymentStatus;
  confirmedVia: PaymentConfirmedVia | null;
  statusReason: PaymentStatusReason | null;
  statusNote: string | null;
  qrPayload: string | null;
  expiresAt: Date | null;
  paidAt: Date | null;
  guestSessionId?: string | null;
  reservationPaymentId?: string | null;
}

export interface TodayPaymentRecord {
  id: string;
  visitId: string;
  seatLabel: string;
  partNo: number;
  partCount: number;
  amount: string;
  method: PaymentMethod;
  status: PaymentStatus;
  confirmedVia: PaymentConfirmedVia | null;
  slipTransRef: string | null;
  statusReason: PaymentStatusReason | null;
  paidAt: Date | null;
  createdAt: Date;
}

/** A payment stamped paid inside a time window, any status, with who confirmed it last (BRIEF-117 P-4). */
export interface IPaidPaymentRecord {
  id: string;
  seatLabel: string;
  amount: string;
  method: PaymentMethod;
  status: PaymentStatus;
  confirmedVia: PaymentConfirmedVia | null;
  statusReason: PaymentStatusReason | null;
  statusNote: string | null;
  paidAt: Date;
  /** `payment.updated_by` display name: on mark-paid that is the confirmer. */
  confirmedByName: string | null;
}

export type VisitDepositStatus = 'pending' | 'paid' | 'applied' | 'refunded' | 'forfeited';

/** A `reservation_payment` row of kind `deposit`, as checkout sees it (BRIEF-109 P-4). */
export interface IVisitDepositRecord {
  id: string;
  amount: string;
  method: PaymentMethod;
  confirmedVia: PaymentConfirmedVia | null;
  status: VisitDepositStatus;
}

/** Change given back when the deposit is larger than the bill (`payment_refund`, append-only). */
export interface INewPaymentRefund {
  paymentId: string;
  amount: string;
  method: 'transfer' | 'cash';
  note: string;
}
