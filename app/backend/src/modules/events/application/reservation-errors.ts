import type { ReservationConflictData } from '@bar/contracts';
import { DomainException } from '../../../common/domain-exception.js';

// The DomainExceptions staff bookings throw (BRIEF-100 P-3, P-5, P-7, P-8), shared by both services.

export function reservationNotFound(): DomainException {
  return new DomainException('NOT_FOUND', 'ไม่พบการจอง', 404);
}

/** P-7: any write on a row that is no longer `booked`. */
export function reservationNotOpen(): DomainException {
  return new DomainException('RESERVATION_NOT_OPEN', 'การจองนี้ไม่ได้อยู่ในสถานะจองแล้ว', 409, {
    reason: 'not_pending',
  });
}

/** P-3: a staff route on a whole-bar row. */
export function wholeBarNeedsOwnerRoute(): DomainException {
  return new DomainException('INVALID_STATE_TRANSITION', 'การเหมาร้านแก้ไขได้จากเมนูเหมาร้านเท่านั้น', 409);
}

/** P-5 from a seat write: no data. */
export function nightTakenByWholeBar(): DomainException {
  return new DomainException('RESERVATION_CONFLICT', 'ช่วงเวลานี้มีการเหมาร้านแล้ว', 409);
}

/** P-5 from a whole-bar write: the bookings in the way, or none for a published ticketed event (PS6). */
export function nightNotFree(data: ReservationConflictData): DomainException {
  return new DomainException('RESERVATION_CONFLICT', 'ช่วงเวลานี้มีการจองหรืออีเวนต์อยู่แล้ว', 409, data);
}

export function invalidSeats(): DomainException {
  return new DomainException('VALIDATION_ERROR', 'ไม่พบโต๊ะ หรือโต๊ะนี้ปิดใช้แล้ว', 400);
}

export function releaseTooLate(): DomainException {
  return new DomainException('VALIDATION_ERROR', 'ขยายเวลาปล่อยโต๊ะได้ไม่เกิน 12 ชั่วโมงหลังเวลาจอง', 400);
}

export function seatNotInBooking(): DomainException {
  return new DomainException('VALIDATION_ERROR', 'โต๊ะนี้ไม่ได้อยู่ในการจอง หรือปิดใช้แล้ว', 400);
}
