import { z } from 'zod';
import { UuidSchema } from './common.js';
import { ErrorCodeSchema } from './errors.js';
import { CapacityBelowSoldDataSchema, ReservationNotOpenDataSchema } from './events.js';
import { MenuItemSchema, UnavailableReasonSchema } from './menu.js';
import { MissingPermissionsSchema } from './permissions.js';
import { PaymentAttemptSchema } from './payments.js';
import { ReservationConflictDataSchema } from './reservations.js';
import { ShiftAlreadyOpenDataSchema } from './shift.js';
import { IamLockoutDataSchema } from './staff.js';
import { HoldLimitDataSchema, SoldOutDataSchema, TicketUsedDataSchema, TicketWrongEventDataSchema } from './tickets.js';

// Null on every error except ITEM_UNAVAILABLE (per-line reasons),
// PAYMENT_IN_FLIGHT (the attempt already waiting on the visit) and
// MENU_ITEM_STALE (the item as stored now) and FORBIDDEN from the permission guard (the codes the caller lacked)
// and IAM_LOCKOUT (why the write was refused) and RESERVATION_NOT_OPEN (why the month or booking is not open)
// and RESERVATION_CONFLICT from whole-bar writes (the bookings in the way)
// and SHIFT_ALREADY_OPEN (who opened the shift that is open, and when)
// and the ticketing data (BRIEF-140 P-5): seats below sold + held, HOLD_LIMIT, SOLD_OUT, TICKET_USED
// and TICKET_WRONG_EVENT (DR-068: the other event's title and start).
export const ApiErrorDataSchema = z.union([
  z.null(),
  z.object({
    details: z.array(
      z.object({
        variantId: UuidSchema,
        reason: UnavailableReasonSchema,
      }),
    ),
  }),
  z.object({
    details: PaymentAttemptSchema,
  }),
  z.object({
    details: MenuItemSchema,
  }),
  MissingPermissionsSchema,
  IamLockoutDataSchema,
  ReservationNotOpenDataSchema,
  ReservationConflictDataSchema,
  ShiftAlreadyOpenDataSchema,
  CapacityBelowSoldDataSchema,
  HoldLimitDataSchema,
  SoldOutDataSchema,
  TicketUsedDataSchema,
  TicketWrongEventDataSchema,
]);

export const ApiErrorSchema = z.object({
  status: z.number().int(),
  code: ErrorCodeSchema,
  message: z.union([z.string(), z.array(z.string())]),
  data: ApiErrorDataSchema,
});
