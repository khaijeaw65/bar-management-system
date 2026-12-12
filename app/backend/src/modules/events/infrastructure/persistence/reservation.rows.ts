import {
  PaymentConfirmedViaSchema,
  PaymentMethodSchema,
  ReservationDepositStatusSchema,
  ReservationPaymentKindSchema,
  ReservationScopeSchema,
  ReservationSeatSchema,
  ReservationSourceSchema,
  ReservationStatusSchema,
} from '@bar/contracts';
import { z } from 'zod';
import { readDate, readOptionalDate, readOptionalText, readText } from '../../../../common/persistence/row-values.js';
import type {
  ILockedReservation,
  IOverlappingReservation,
  IReservationPaymentForPay,
  IReservationPaymentRecord,
  IReservationRecord,
  ISeatState,
} from '../../domain/reservations.types.js';
import type { ReservationPaymentEntity } from './reservation-payment.entity.js';

const SeatListSchema = z.array(ReservationSeatSchema);
const TextListSchema = z.array(z.string());

export function toReservationRecord(row: Record<string, unknown>): IReservationRecord {
  return {
    id: readText(row.id),
    scope: ReservationScopeSchema.parse(row.scope),
    source: ReservationSourceSchema.parse(row.source),
    status: ReservationStatusSchema.parse(row.status),
    startsAt: readDate(row.starts_at),
    releaseAt: readOptionalDate(row.release_at),
    endsAt: readOptionalDate(row.ends_at),
    guestName: readText(row.guest_name),
    guestPhone: readOptionalText(row.guest_phone),
    headcount: Number(row.headcount),
    note: readOptionalText(row.note),
    seats: SeatListSchema.parse(row.seats),
    visitId: readOptionalText(row.visit_id),
    depositStatus: ReservationDepositStatusSchema.nullable().parse(row.deposit_status),
    depositAmount: readOptionalText(row.deposit_amount),
    feeStatus: ReservationDepositStatusSchema.nullable().parse(row.fee_status),
    feeAmount: readOptionalText(row.fee_amount),
    createdAt: readDate(row.created_at),
    updatedAt: readDate(row.updated_at),
  };
}

export function toLockedReservation(row: Record<string, unknown>): ILockedReservation {
  return {
    id: readText(row.id),
    scope: ReservationScopeSchema.parse(row.scope),
    status: ReservationStatusSchema.parse(row.status),
    startsAt: readDate(row.starts_at),
    releaseAt: readOptionalDate(row.release_at),
    endsAt: readOptionalDate(row.ends_at),
    guestName: readText(row.guest_name),
    headcount: Number(row.headcount),
    seatIds: TextListSchema.parse(row.seat_ids),
  };
}

export function toSeatState(row: Record<string, unknown>): ISeatState {
  return { id: readText(row.id), label: readText(row.label), isActive: row.is_active === true };
}

export function toOverlappingReservation(row: Record<string, unknown>): IOverlappingReservation {
  return {
    id: readText(row.id),
    guestName: readText(row.guest_name),
    startsAt: readDate(row.starts_at),
    seats: TextListSchema.parse(row.seats),
  };
}

export function toReservationPaymentRecord(row: Record<string, unknown>): IReservationPaymentRecord {
  return {
    id: readText(row.id),
    reservationId: readText(row.reservation_id),
    kind: ReservationPaymentKindSchema.parse(row.kind),
    amount: readText(row.amount),
    method: PaymentMethodSchema.parse(row.method),
    status: ReservationDepositStatusSchema.parse(row.status),
    qrPayload: readOptionalText(row.qr_payload),
    slipTransRef: readOptionalText(row.slip_trans_ref),
    confirmedVia: PaymentConfirmedViaSchema.nullable().parse(row.confirmed_via),
    paidAt: readOptionalDate(row.paid_at),
    resolvedBy: readOptionalText(row.resolved_by),
    resolvedNote: readOptionalText(row.resolved_note),
  };
}

export function toReservationPaymentForPay(row: Record<string, unknown>): IReservationPaymentForPay {
  const reservationStatus = ReservationStatusSchema.parse(row.reservation_status);
  const payment = row.id === null || row.id === undefined ? null : toReservationPaymentRecord(row);
  return { reservationStatus, payment };
}

export function fromReservationPaymentEntity(entity: ReservationPaymentEntity): IReservationPaymentRecord {
  return {
    id: entity.id,
    reservationId: entity.reservationId,
    kind: entity.kind,
    amount: entity.amount,
    method: entity.method,
    status: entity.status,
    qrPayload: entity.qrPayload,
    slipTransRef: entity.slipTransRef,
    confirmedVia: entity.confirmedVia,
    paidAt: entity.paidAt,
    resolvedBy: entity.resolvedBy,
    resolvedNote: entity.resolvedNote,
  };
}
