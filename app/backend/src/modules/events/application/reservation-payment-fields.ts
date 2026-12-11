import type {
  PaymentMethod,
  ReservationPaymentQr,
  ReservationPaymentView,
  ReservationRefundMethod,
  ReservationStatus,
} from '@bar/contracts';
import type { AuditFieldChange } from '../../../common/audit/audit-log.types.js';
import { DomainException } from '../../../common/domain-exception.js';
import type { IReservationPaymentRecord } from '../domain/reservations.types.js';

export function isPayableBooking(status: ReservationStatus): boolean {
  return status === 'booked' || status === 'arrived';
}

export function paymentNotFound(): DomainException {
  return new DomainException('NOT_FOUND', 'ไม่พบรายการชำระเงินของการจองนี้', 404);
}

export function invalidPaymentTransition(): DomainException {
  return new DomainException('INVALID_STATE_TRANSITION', 'สถานะรายการชำระเงินไม่ถูกต้อง', 409);
}

export function toReservationPaymentQr(
  record: IReservationPaymentRecord,
  qrPayload: string,
): ReservationPaymentQr {
  return { qrPayload, amount: record.amount, kind: record.kind };
}

export function toReservationPaymentView(record: IReservationPaymentRecord): ReservationPaymentView {
  return {
    id: record.id,
    kind: record.kind,
    amount: record.amount,
    method: record.method,
    status: record.status,
    confirmedVia: record.confirmedVia,
    paidAt: record.paidAt ? record.paidAt.toISOString() : null,
    resolvedNote: record.resolvedNote,
  };
}

export function buildRecordAuditFields(
  previousMethod: PaymentMethod,
  nextMethod: PaymentMethod,
  note: string | null,
): Record<string, AuditFieldChange> {
  const fields: Record<string, AuditFieldChange> = {
    status: { from: 'pending', to: 'paid' },
    method: { from: previousMethod, to: nextMethod },
  };
  if (note !== null) fields.note = { from: null, to: note };
  return fields;
}

export function buildRefundAuditFields(
  refundMethod: ReservationRefundMethod,
  note: string,
): Record<string, AuditFieldChange> {
  return {
    status: { from: 'paid', to: 'refunded' },
    note: { from: null, to: note },
    refundMethod: { from: null, to: refundMethod },
  };
}

export function buildForfeitAuditFields(note: string | null): Record<string, AuditFieldChange> {
  const fields: Record<string, AuditFieldChange> = {
    status: { from: 'paid', to: 'forfeited' },
  };
  if (note !== null) fields.note = { from: null, to: note };
  return fields;
}
