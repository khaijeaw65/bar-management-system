import { z } from 'zod';
import { IsoDateTimeSchema, MoneySchema, UuidSchema } from './common.js';

// Staff bookings E② (BRIEF-100 P-2, P-4, P-7) · guest requests E③ (BRIEF-101 P-2, P-8) · confirm E④ (BRIEF-103 P-2).
// Paying, refunding and forfeiting deposits come in E⑥.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MAX_RELEASE_HOURS = 12;
const MAX_WHOLE_BAR_HOURS = 24;
const MAX_LIST_DAYS = 31;

export const ReservationScopeSchema = z.enum(['seats', 'whole_bar']);
export type ReservationScope = z.infer<typeof ReservationScopeSchema>;

export const ReservationSourceSchema = z.enum(['staff', 'guest']);
export type ReservationSource = z.infer<typeof ReservationSourceSchema>;

export const ReservationStatusSchema = z.enum(['requested', 'booked', 'arrived', 'released', 'cancelled', 'declined']);
export type ReservationStatus = z.infer<typeof ReservationStatusSchema>;

// = `reservation_payment.status` (PS7): E④ writes `pending`, E⑥ the rest.
export const ReservationDepositStatusSchema = z.enum(['pending', 'paid', 'applied', 'refunded', 'forfeited']);
export type ReservationDepositStatus = z.infer<typeof ReservationDepositStatusSchema>;

const GuestNameSchema = z.string().trim().min(1, 'กรุณากรอกชื่อลูกค้า').max(100, 'ชื่อลูกค้ายาวเกิน 100 ตัวอักษร');
// Trimmed first, so a blank phone fails the pattern (key required: null means "no phone").
const GuestPhoneSchema = z
  .string()
  .trim()
  .regex(/^[0-9+\- ]{6,20}$/, 'เบอร์โทรไม่ถูกต้อง')
  .nullable();
// A guest request always carries a phone: the shop calls back to confirm (BRIEF-101 P-2).
const RequestPhoneSchema = z.string().trim().regex(/^[0-9+\- ]{6,20}$/, 'เบอร์โทรไม่ถูกต้อง');
const HeadcountSchema = z
  .number()
  .int('จำนวนคนต้องเป็นจำนวนเต็ม')
  .min(1, 'จำนวนคนต้องอย่างน้อย 1')
  .max(500, 'จำนวนคนต้องไม่เกิน 500');
const NoteSchema = z.string().trim().max(1000, 'หมายเหตุยาวเกิน 1000 ตัวอักษร').nullable();

const TableSeatIdsSchema = z
  .array(UuidSchema, 'กรุณาเลือกโต๊ะ')
  .min(1, 'กรุณาเลือกโต๊ะอย่างน้อย 1 โต๊ะ')
  .max(20, 'เลือกโต๊ะได้ไม่เกิน 20 โต๊ะ')
  .refine((ids) => new Set(ids).size === ids.length, 'เลือกโต๊ะซ้ำกัน');

function hoursAfter(later: string, earlier: string): number {
  return (Date.parse(later) - Date.parse(earlier)) / HOUR_MS;
}

/** Seat booking, the whole form, for create and PATCH alike (P-2). */
export const ReservationSeatsWriteSchema = z
  .strictObject({
    tableSeatIds: TableSeatIdsSchema,
    startsAt: IsoDateTimeSchema,
    releaseAt: IsoDateTimeSchema.nullable(),
    guestName: GuestNameSchema,
    guestPhone: GuestPhoneSchema,
    headcount: HeadcountSchema,
    note: NoteSchema,
  })
  .refine((body) => body.releaseAt === null || hoursAfter(body.releaseAt, body.startsAt) > 0, {
    message: 'เวลาปล่อยโต๊ะต้องหลังเวลาจอง',
    path: ['releaseAt'],
  })
  .refine((body) => body.releaseAt === null || hoursAfter(body.releaseAt, body.startsAt) <= MAX_RELEASE_HOURS, {
    message: 'เวลาปล่อยโต๊ะต้องไม่เกิน 12 ชั่วโมงหลังเวลาจอง',
    path: ['releaseAt'],
  });
export type ReservationSeatsWrite = z.infer<typeof ReservationSeatsWriteSchema>;

/** Whole bar entered by the owner, the whole form (P-2). */
export const WholeBarWriteSchema = z
  .strictObject({
    startsAt: IsoDateTimeSchema,
    endsAt: IsoDateTimeSchema,
    guestName: GuestNameSchema,
    guestPhone: GuestPhoneSchema,
    headcount: HeadcountSchema,
    note: NoteSchema,
  })
  .refine((body) => hoursAfter(body.endsAt, body.startsAt) > 0, {
    message: 'เวลาจบต้องหลังเวลาเริ่ม',
    path: ['endsAt'],
  })
  .refine((body) => hoursAfter(body.endsAt, body.startsAt) <= MAX_WHOLE_BAR_HOURS, {
    message: 'เหมาร้านได้ไม่เกิน 24 ชั่วโมง',
    path: ['endsAt'],
  });
export type WholeBarWrite = z.infer<typeof WholeBarWriteSchema>;

/**
 * Staff confirm a seat request (BRIEF-103 P-2): the tables, when to release them, the deposit the POS
 * pre-filled (฿0 allowed). Both keys are required; `releaseAt` against the booking time is checked in the service.
 */
export const ConfirmSeatRequestSchema = z.strictObject({
  tableSeatIds: TableSeatIdsSchema,
  releaseAt: IsoDateTimeSchema.nullable(),
  depositAmount: MoneySchema,
});
export type ConfirmSeatRequest = z.infer<typeof ConfirmSeatRequestSchema>;

/** The owner confirms a whole-bar request (BRIEF-103 P-2): fee and deposit both set, `0.00` meaning none. */
export const ConfirmWholeBarSchema = z.strictObject({ feeAmount: MoneySchema, depositAmount: MoneySchema });
export type ConfirmWholeBar = z.infer<typeof ConfirmWholeBarSchema>;

export const ReservationExtendSchema = z.strictObject({
  minutes: z.union([z.literal(15), z.literal(30), z.literal(60)], 'ขยายเวลาได้ 15, 30 หรือ 60 นาที'),
});
export type ReservationExtend = z.infer<typeof ReservationExtendSchema>;

export const ReservationArriveSchema = z.strictObject({ tableSeatId: UuidSchema });
export type ReservationArrive = z.infer<typeof ReservationArriveSchema>;

/** Rows whose startsAt is in [from, to), at most 31 days. */
export const ReservationListQuerySchema = z
  .object({ from: IsoDateTimeSchema, to: IsoDateTimeSchema })
  .refine((query) => Date.parse(query.to) > Date.parse(query.from), {
    message: 'ช่วงเวลาไม่ถูกต้อง',
    path: ['to'],
  })
  .refine((query) => Date.parse(query.to) - Date.parse(query.from) <= MAX_LIST_DAYS * DAY_MS, {
    message: 'ช่วงเวลาต้องไม่เกิน 31 วัน',
    path: ['to'],
  });
export type ReservationListQuery = z.infer<typeof ReservationListQuerySchema>;

export const ReservationSeatSchema = z.object({ id: UuidSchema, label: z.string() });
export type ReservationSeat = z.infer<typeof ReservationSeatSchema>;

export const ReservationSchema = z.object({
  id: UuidSchema,
  scope: ReservationScopeSchema,
  source: ReservationSourceSchema,
  status: ReservationStatusSchema,
  startsAt: IsoDateTimeSchema,
  releaseAt: IsoDateTimeSchema.nullable(),
  endsAt: IsoDateTimeSchema.nullable(),
  guestName: z.string(),
  guestPhone: z.string().nullable(),
  headcount: z.number().int(),
  note: z.string().nullable(),
  seats: z.array(ReservationSeatSchema),
  visitId: UuidSchema.nullable(),
  depositStatus: ReservationDepositStatusSchema.nullable(),
  depositAmount: MoneySchema.nullable(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type Reservation = z.infer<typeof ReservationSchema>;

export const ReservationListSchema = z.array(ReservationSchema);
export type ReservationList = z.infer<typeof ReservationListSchema>;

export const ReservationArriveResultSchema = z.object({
  reservation: ReservationSchema,
  visitId: UuidSchema,
  headcount: z.number().int(),
});
export type ReservationArriveResult = z.infer<typeof ReservationArriveResultSchema>;

/** `RESERVATION_CONFLICT` data from whole-bar writes (P-7, PS6): never a phone. Seat writes and PS4 send null. */
export const ReservationConflictDataSchema = z.object({
  overlapping: z.array(
    z.object({
      id: UuidSchema,
      guestName: z.string(),
      startsAt: IsoDateTimeSchema,
      seats: z.array(z.string()),
    }),
  ),
});
export type ReservationConflictData = z.infer<typeof ReservationConflictDataSchema>;

/**
 * Guest booking request from the public page (BRIEF-101 P-2): seats or whole bar, consent ticked, a Turnstile
 * token. `endsAt` only for a whole bar. "In the future" is checked by the API against its own clock.
 */
export const ReservationRequestWriteSchema = z
  .strictObject({
    scope: ReservationScopeSchema,
    startsAt: IsoDateTimeSchema,
    endsAt: IsoDateTimeSchema.optional(),
    guestName: GuestNameSchema,
    guestPhone: RequestPhoneSchema,
    headcount: HeadcountSchema,
    note: NoteSchema,
    consent: z.literal(true, 'กรุณายินยอมให้ร้านเก็บชื่อและเบอร์โทร'),
    turnstileToken: z.string().min(1, 'กรุณายืนยันว่าไม่ใช่บอท').max(2048, 'โทเคนยืนยันยาวเกินไป'),
  })
  .refine((body) => body.scope === 'whole_bar' || body.endsAt === undefined, {
    message: 'คำขอจองโต๊ะไม่มีเวลาจบ',
    path: ['endsAt'],
  })
  .refine((body) => body.scope === 'seats' || body.endsAt !== undefined, {
    message: 'กรุณาระบุเวลาจบ',
    path: ['endsAt'],
  })
  .refine((body) => body.endsAt === undefined || hoursAfter(body.endsAt, body.startsAt) > 0, {
    message: 'เวลาจบต้องหลังเวลาเริ่ม',
    path: ['endsAt'],
  })
  .refine((body) => body.endsAt === undefined || hoursAfter(body.endsAt, body.startsAt) <= MAX_WHOLE_BAR_HOURS, {
    message: 'เหมาร้านได้ไม่เกิน 24 ชั่วโมง',
    path: ['endsAt'],
  });
export type ReservationRequestWrite = z.infer<typeof ReservationRequestWriteSchema>;

/** What the guest gets back (AC 1): nothing beyond the id, status, scope and time. */
export const ReservationRequestReceiptSchema = z.object({
  id: UuidSchema,
  status: ReservationStatusSchema,
  scope: ReservationScopeSchema,
  startsAt: IsoDateTimeSchema,
});
export type ReservationRequestReceipt = z.infer<typeof ReservationRequestReceiptSchema>;
