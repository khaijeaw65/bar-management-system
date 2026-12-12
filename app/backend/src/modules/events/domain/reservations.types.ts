import type {
  PaymentConfirmedVia,
  PaymentMethod,
  ReservationDepositStatus,
  ReservationPaymentKind,
  ReservationScope,
  ReservationSource,
  ReservationStatus,
} from '@bar/contracts';

/** Domain shapes for staff bookings E② (BRIEF-100) and guest requests E③ (BRIEF-101). */

export interface IReservationSeat {
  id: string;
  label: string;
}

export interface IReservationRecord {
  id: string;
  scope: ReservationScope;
  source: ReservationSource;
  status: ReservationStatus;
  startsAt: Date;
  releaseAt: Date | null;
  endsAt: Date | null;
  guestName: string;
  guestPhone: string | null;
  headcount: number;
  note: string | null;
  /** Ordered by `sort_order, label` (P-10a). */
  seats: IReservationSeat[];
  visitId: string | null;
  /** The `deposit` row's status and amount (PS7, BRIEF-103 P-5); both null without one. */
  depositStatus: ReservationDepositStatus | null;
  depositAmount: string | null;
  /** The `fee` row's status and amount (BRIEF-105 P-7); both null without one. */
  feeStatus: ReservationDepositStatus | null;
  feeAmount: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** The row as a write sees it under `FOR UPDATE` (P-11). */
export interface ILockedReservation {
  id: string;
  scope: ReservationScope;
  status: ReservationStatus;
  startsAt: Date;
  releaseAt: Date | null;
  /** Whole-bar rows only; the confirm window comes from here (BRIEF-103 P-2). */
  endsAt: Date | null;
  guestName: string;
  headcount: number;
  seatIds: string[];
}

/** The writable columns of the whole form, already checked; `phonePurgeAt` follows the phone (P-9). */
export interface IReservationFields {
  startsAt: Date;
  releaseAt: Date | null;
  endsAt: Date | null;
  guestName: string;
  guestPhone: string | null;
  headcount: number;
  note: string | null;
  phonePurgeAt: Date | null;
}

export interface INewReservation {
  scope: ReservationScope;
  fields: IReservationFields;
  tableSeatIds: string[];
}

/** A guest request from the public page (BRIEF-101 P-1): no seats, consent recorded at receipt. */
export interface INewReservationRequest {
  scope: ReservationScope;
  fields: IReservationFields;
  consentAt: Date;
}

/** What confirming a seat request writes: the seats and the release time (BRIEF-103 P-2). */
export interface ISeatConfirmation {
  id: string;
  releaseAt: Date | null;
  tableSeatIds: string[];
}

export interface IReservationUpdate {
  id: string;
  fields: IReservationFields;
  /** Replaces the seat set; null keeps it (whole bar has none). */
  tableSeatIds: string[] | null;
}

export interface ISeatState {
  id: string;
  label: string;
  isActive: boolean;
}

/** A blocking booking in a whole-bar write's way (P-7): never the phone. */
export interface IOverlappingReservation {
  id: string;
  guestName: string;
  startsAt: Date;
  seats: string[];
}

export interface IReservationRange {
  from: Date;
  to: Date;
}

/** A closed time window `[startsAt, endsAt]` (P-5). */
export interface IBookingWindow {
  startsAt: Date;
  endsAt: Date;
}

/** Whole-bar overlap check: every blocking booking, minus the row being edited. */
export interface IOverlapQuery {
  window: IBookingWindow;
  excludeId: string | null;
}

/** The visit a booked guest's arrival opens (P-8). */
export interface IReservedVisit {
  tableSeatId: string;
  guestLabel: string;
  staffId: string;
}

/** "ลูกค้ามาแล้ว": the seat chosen and the staff member at the POS. */
export interface IArrival {
  tableSeatId: string;
  staffId: string;
}

/** What the arrive transaction hands back for the after-commit work and the response. */
export interface IArrivedBooking {
  visitId: string;
  headcount: number;
  scope: ReservationScope;
}

/** A whole bar and the private event written with it, for the after-commit log (BRIEF-103 P-7). */
export interface IPrivateBooking {
  reservationId: string;
  eventId: string;
}

/** A pending money row written at confirm (BRIEF-103 P-3): the amount stays a decimal string, always > 0. */
export interface INewReservationPayment {
  reservationId: string;
  kind: ReservationPaymentKind;
  amount: string;
}

/** Domain shape of one `reservation_payment` row (BRIEF-105, NEST-04). */
export interface IReservationPaymentRecord {
  id: string;
  reservationId: string;
  kind: ReservationPaymentKind;
  amount: string;
  method: PaymentMethod;
  status: ReservationDepositStatus;
  qrPayload: string | null;
  slipTransRef: string | null;
  confirmedVia: PaymentConfirmedVia | null;
  paidAt: Date | null;
  resolvedBy: string | null;
  resolvedNote: string | null;
}

/** Pre-transaction read for outside-tx slip verify (BRIEF-105 P-3): booking status + optional payment row. */
export interface IReservationPaymentForPay {
  reservationStatus: ReservationStatus;
  payment: IReservationPaymentRecord | null;
}

/** One purge batch (BRIEF-101 P-7): ids selected vs rows cleared. */
export interface IPurgeBatch {
  selected: number;
  cleared: number;
}
