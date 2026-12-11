import type {
  PaymentMethod,
  ReservationPaymentKind,
  ReservationRefundMethod,
} from '@bar/contracts';
import type { SlipCheck, SlipVerifyResult } from '../../payment/domain/ports/slip-verifier.port.js';

export type VerifiedSlip = Extract<SlipVerifyResult, { kind: 'verified' }>;

export interface IReservationPaymentTarget {
  reservationId: string;
  kind: ReservationPaymentKind;
}

export interface IVerifyReservationSlipCommand {
  reservationId: string;
  kind: ReservationPaymentKind;
  slip: SlipCheck;
}

export interface ISlipRejectEvidence {
  transRef?: string;
  amount?: string;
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
