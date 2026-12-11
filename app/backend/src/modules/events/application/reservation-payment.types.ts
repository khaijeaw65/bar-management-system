import type {
  PaymentMethod,
  ReservationPaymentKind,
  ReservationRefundMethod,
} from '@bar/contracts';

export interface IReservationPaymentTarget {
  reservationId: string;
  kind: ReservationPaymentKind;
}

export interface IRecordReservationPaymentCommand {
  reservationId: string;
  kind: ReservationPaymentKind;
  method: PaymentMethod;
  note: string | null;
}

export interface IRefundReservationPaymentCommand {
  reservationId: string;
  kind: ReservationPaymentKind;
  method: ReservationRefundMethod;
  note: string;
  staffId: string;
}

export interface IForfeitReservationPaymentCommand {
  reservationId: string;
  kind: ReservationPaymentKind;
  note: string | null;
  staffId: string;
}
