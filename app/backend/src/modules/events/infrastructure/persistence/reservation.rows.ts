import {
  ReservationDepositStatusSchema,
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
  IReservationRecord,
  ISeatState,
} from '../../domain/reservations.types.js';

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
