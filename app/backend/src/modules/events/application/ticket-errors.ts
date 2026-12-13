import type { TicketUsedData, TicketWrongEventData } from '@bar/contracts';
import type { AuditFieldChange } from '../../../common/audit/audit-log.types.js';
import { DomainException } from '../../../common/domain-exception.js';
import type { HoldLimitReason } from '../domain/tickets.types.js';
import { HoldLimitException } from './hold-limit.exception.js';

// The DomainExceptions a ticket hold throws (BRIEF-141 P-3, P-6), and the slip → issue answers (BRIEF-142).

/** P-3.1: unknown, draft, cancelled, open, unpriced, unseated or ended — one answer for all. */
export function ticketEventNotOnSale(): DomainException {
  return new DomainException('NOT_FOUND', 'ไม่พบอีเวนต์ที่เปิดขายตั๋ว', 404);
}

/** PS6: fewer seats left than asked. */
export function soldOut(available: number): DomainException {
  return new DomainException('SOLD_OUT', 'ตั๋วไม่พอ', 409, { available });
}

/** PS2: a per-order or per-phone cap. */
export function holdLimit(reason: Exclude<HoldLimitReason, 'rate'>, remaining: number): HoldLimitException {
  return new HoldLimitException({ reason, remaining }, null);
}

/** PS2 / P-2: too many holds from one phone in the hour; `Retry-After` comes from the counter's TTL. */
export function holdRateLimit(retryAfterSeconds: number): HoldLimitException {
  return new HoldLimitException({ reason: 'rate', remaining: 0 }, retryAfterSeconds);
}

/** Events PS4 "checked again at ticket purchase": a confirmed whole bar overlaps the event. */
export function ticketNightTakenByWholeBar(): DomainException {
  return new DomainException('RESERVATION_CONFLICT', 'คืนนั้นมีการเหมาร้านแล้ว — ขายตั๋วไม่ได้', 409);
}

// The slip → issue answers (BRIEF-142 P-1 to P-3; copy from ticketing ui.md *Messages*).

/** P-2: in-transaction refusals after EasySlip verified a slip — each leaves one `REJECT` audit row after the rollback. */
export const AUDITED_TICKET_SLIP_CODES = new Set([
  'SLIP_WRONG_RECEIVER',
  'SLIP_RECEIVER_UNCLEAR',
  'SLIP_AMOUNT_MISMATCH',
  'SLIP_ALREADY_USED',
  'INVALID_STATE_TRANSITION',
]);

/** R2: a late slip and no seat left — the money arrived, so the guest is sent to the venue for a refund. */
export function holdExpiredSoldOut(): DomainException {
  return new DomainException('HOLD_EXPIRED_SOLD_OUT', 'ที่เต็มแล้ว — ออกตั๋วไม่ได้ กรุณาติดต่อร้านเพื่อคืนเงิน', 409);
}

/** PS3: any amount other than the hold's — more is refused too, the hold stays unchanged. */
export function slipAmountMismatch(): DomainException {
  return new DomainException('SLIP_AMOUNT_MISMATCH', 'ยอดในสลิปไม่ตรง — ติดต่อร้าน', 422);
}

/** P-1 (Rev 2): an unknown or malformed hold id. */
export function ticketHoldNotFound(): DomainException {
  return new DomainException('NOT_FOUND', 'ไม่พบรายการซื้อตั๋ว', 404);
}

/** P-1 (Rev 2), ui.md PG3: an unknown or malformed e-ticket token. */
export function eTicketNotFound(): DomainException {
  return new DomainException('NOT_FOUND', 'ไม่พบตั๋ว', 404);
}

/** P-3.6: `buildSlipPaidAuditFields` of `reservation-slip-errors.ts` starts from `pending`; a hold starts `held`. */
export function buildSlipPaidAuditFields(transRef: string, slipAmount: string): Record<string, AuditFieldChange> {
  return {
    status: { from: 'held', to: 'paid' },
    transRef: { from: null, to: transRef },
    slipAmount: { from: null, to: slipAmount },
  };
}

// The door answers (BRIEF-143 P-2; copy from ticketing ui.md *Messages*).

/** P-2: already checked in — the first time and the staff who did it (I-1). */
export function ticketUsed(data: TicketUsedData): DomainException {
  return new DomainException('TICKET_USED', 'ตั๋วนี้เข้างานไปแล้ว', 409, data);
}

/** P-2: the code exists, but in another event — BRIEF-151 P-2 (DR-068): named, so the screen can say which. */
export function ticketWrongEvent(data: TicketWrongEventData): DomainException {
  return new DomainException('TICKET_WRONG_EVENT', 'ตั๋วของงานอื่น', 409, data);
}

/** PS4: the code exists in no event. */
export function ticketNotFound(): DomainException {
  return new DomainException('TICKET_NOT_FOUND', 'ไม่พบรหัสนี้', 404);
}
