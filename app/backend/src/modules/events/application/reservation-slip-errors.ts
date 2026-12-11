import type { AuditFieldChange } from '../../../common/audit/audit-log.types.js';
import { DomainException } from '../../../common/domain-exception.js';
import type { SlipVerifyResult } from '../../payment/domain/ports/slip-verifier.port.js';
import type { ISlipRejectEvidence } from './reservation-payment.types.js';

/**
 * BRIEF-105 P-3 / P-6: in-transaction rejections that must leave a `REJECT` audit row in a separate transaction
 * after EasySlip returned a verified slip (including late cancel / hand-record races where real money arrived).
 */
export const AUDITED_SLIP_REJECTION_CODES = new Set([
  'SLIP_WRONG_RECEIVER',
  'SLIP_RECEIVER_UNCLEAR',
  'SLIP_AMOUNT_SHORT',
  'SLIP_ALREADY_USED',
  'RESERVATION_NOT_OPEN',
  'INVALID_STATE_TRANSITION',
]);

/** Same codes and Thai messages as `present-payment.ts:100-108` (BRIEF-105 P-6). */
export function providerRejection(result: Exclude<SlipVerifyResult, { kind: 'verified' }>): DomainException {
  if (result.kind === 'invalid') {
    return new DomainException('SLIP_INVALID', 'อ่านสลิปไม่ได้ — สแกนใหม่หรือถ่ายรูป', 422);
  }
  if (result.kind === 'pending') {
    return new DomainException('SLIP_PENDING', 'สลิปกรุงเทพฯ ยังไม่พร้อม — รอ 5 นาทีแล้วสแกนใหม่', 409);
  }
  return new DomainException('SLIP_SERVICE_UNAVAILABLE', 'ตรวจสลิปไม่ได้ชั่วคราว', 503);
}

export function wrongReceiver(): DomainException {
  return new DomainException('SLIP_WRONG_RECEIVER', 'โอนเข้าบัญชีอื่น', 422);
}

export function receiverUnclear(): DomainException {
  return new DomainException('SLIP_RECEIVER_UNCLEAR', 'ตรวจบัญชีรับไม่ชัด — ยืนยันด้วยตนเอง', 422);
}

export function amountShort(): DomainException {
  return new DomainException('SLIP_AMOUNT_SHORT', 'ยอดในสลิปน้อยกว่าบิล', 422);
}

export function buildSlipPaidAuditFields(
  transRef: string,
  slipAmount: string,
): Record<string, AuditFieldChange> {
  return {
    status: { from: 'pending', to: 'paid' },
    transRef: { from: null, to: transRef },
    slipAmount: { from: null, to: slipAmount },
  };
}

export function buildSlipRejectAuditFields(
  reason: string,
  evidence: ISlipRejectEvidence,
): Record<string, AuditFieldChange> {
  const fields: Record<string, AuditFieldChange> = {
    reason: { from: null, to: reason },
  };
  if (evidence.transRef) fields.transRef = { from: null, to: evidence.transRef };
  if (evidence.amount) fields.amount = { from: null, to: evidence.amount };
  return fields;
}
