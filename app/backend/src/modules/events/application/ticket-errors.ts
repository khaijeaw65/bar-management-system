import { DomainException } from '../../../common/domain-exception.js';
import type { HoldLimitReason } from '../domain/tickets.types.js';
import { HoldLimitException } from './hold-limit.exception.js';

// The DomainExceptions a ticket hold throws (BRIEF-141 P-3, P-6).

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
