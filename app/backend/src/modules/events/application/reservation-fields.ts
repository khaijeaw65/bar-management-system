import type {
  Reservation,
  ReservationConflictData,
  ReservationRequestWrite,
  ReservationSeatsWrite,
  WholeBarWrite,
} from '@bar/contracts';
import { blankToNull } from '../../../common/http/http-input.js';
import type {
  IBookingWindow,
  IOverlappingReservation,
  IReservationFields,
  IReservationRecord,
} from '../domain/reservations.types.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
// I-3 / P-9: the phone goes 30 days after the booking date, whoever entered it.
const PHONE_KEPT_MS = 30 * DAY_MS;
// P-2: a release is at most 12 hours after the booking time, extensions included.
const MAX_RELEASE_MS = 12 * HOUR_MS;

/** Checked seat-booking form → stored columns (P-2, P-9). */
export function seatFields(input: ReservationSeatsWrite): IReservationFields {
  const startsAt = new Date(input.startsAt);
  return {
    startsAt,
    releaseAt: input.releaseAt === null ? null : new Date(input.releaseAt),
    endsAt: null,
    guestName: input.guestName,
    guestPhone: input.guestPhone,
    headcount: input.headcount,
    note: blankToNull(input.note),
    phonePurgeAt: phonePurgeAt(startsAt, input.guestPhone),
  };
}

/** Checked whole-bar form → stored columns (P-2, P-9). */
export function wholeBarFields(input: WholeBarWrite): IReservationFields {
  const startsAt = new Date(input.startsAt);
  return {
    startsAt,
    releaseAt: null,
    endsAt: new Date(input.endsAt),
    guestName: input.guestName,
    guestPhone: input.guestPhone,
    headcount: input.headcount,
    note: blankToNull(input.note),
    phonePurgeAt: phonePurgeAt(startsAt, input.guestPhone),
  };
}

/** Checked guest request → stored columns (BRIEF-101 P-1): no release; `endsAt` only for a whole bar. */
export function requestFields(input: ReservationRequestWrite): IReservationFields {
  const startsAt = new Date(input.startsAt);
  return {
    startsAt,
    releaseAt: null,
    endsAt: input.endsAt === undefined ? null : new Date(input.endsAt),
    guestName: input.guestName,
    guestPhone: input.guestPhone,
    headcount: input.headcount,
    note: blankToNull(input.note),
    phonePurgeAt: phonePurgeAt(startsAt, input.guestPhone),
  };
}

/** BRIEF-101 P-4: a seat request holds just its start, a whole-bar request `[startsAt, endsAt]`. */
export function requestWindow(fields: IReservationFields): IBookingWindow {
  return { startsAt: fields.startsAt, endsAt: fields.endsAt ?? fields.startsAt };
}

export function phonePurgeAt(startsAt: Date, guestPhone: string | null): Date | null {
  if (guestPhone === null) return null;
  return new Date(startsAt.getTime() + PHONE_KEPT_MS);
}

/** P-5: a seat booking holds `[startsAt, releaseAt]`, or just its start without a release. */
export function seatWindow(startsAt: Date, releaseAt: Date | null): IBookingWindow {
  return { startsAt, endsAt: releaseAt ?? startsAt };
}

/** P-5: a whole bar holds `[startsAt, endsAt]`. */
export function wholeBarWindow(input: WholeBarWrite): IBookingWindow {
  return { startsAt: new Date(input.startsAt), endsAt: new Date(input.endsAt) };
}

/** AC 8: minutes are added to the release, or to the booking time when there is none yet. */
export function extendedRelease(startsAt: Date, releaseAt: Date | null, minutes: number): Date {
  return new Date((releaseAt ?? startsAt).getTime() + minutes * MINUTE_MS);
}

export function isWithinReleaseLimit(startsAt: Date, releaseAt: Date): boolean {
  return releaseAt.getTime() - startsAt.getTime() <= MAX_RELEASE_MS;
}

/** BRIEF-103 P-3: "> 0" is decided on the decimal string — the amount never becomes a JS number. */
export function isPositiveAmount(amount: string): boolean {
  return /[1-9]/.test(amount);
}

export function toConflictData(overlapping: IOverlappingReservation[]): ReservationConflictData {
  return {
    overlapping: overlapping.map((booking) => ({
      id: booking.id,
      guestName: booking.guestName,
      startsAt: booking.startsAt.toISOString(),
      seats: booking.seats,
    })),
  };
}

/** P-4; the deposit fields come from the `deposit` row, null without one (BRIEF-103 P-5). */
export function toReservation(record: IReservationRecord): Reservation {
  return {
    id: record.id,
    scope: record.scope,
    source: record.source,
    status: record.status,
    startsAt: record.startsAt.toISOString(),
    releaseAt: record.releaseAt?.toISOString() ?? null,
    endsAt: record.endsAt?.toISOString() ?? null,
    guestName: record.guestName,
    guestPhone: record.guestPhone,
    headcount: record.headcount,
    note: record.note,
    seats: record.seats.map((seat) => ({ id: seat.id, label: seat.label })),
    visitId: record.visitId,
    depositStatus: record.depositStatus,
    depositAmount: record.depositAmount,
    feeStatus: record.feeStatus,
    feeAmount: record.feeAmount,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
