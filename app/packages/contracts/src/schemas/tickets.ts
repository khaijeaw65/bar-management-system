import { z } from 'zod';
import { IsoDateTimeSchema, MoneySchema, UuidSchema } from './common.js';
import { VerifySlipSchema } from './payments.js';

// Ticketing (features/ticketing — design P2, Contract additions PS2, PS4–PS6; BRIEF-140 P-5).
// T① puts the shapes on main; the hold, slip, door and screen slices build against this file.

/** R1: 24 letters without I / O, plus digits 2–9 — 32 symbols, typed at the door. */
export const TicketCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-HJ-NP-Z2-9]{6}$/, 'รหัสตั๋วต้องมี 6 ตัว');
export type TicketCode = z.infer<typeof TicketCodeSchema>;

/* ---------- Hold (POST /public/events/:id/holds) ---------- */

export const CreateTicketHoldSchema = z.strictObject({
  buyerName: z.string().trim().min(1, 'กรุณากรอกชื่อ').max(100, 'ชื่อยาวเกิน 100 ตัวอักษร'),
  buyerPhone: z.string().trim().regex(/^[0-9+\- ]{6,20}$/, 'เบอร์โทรไม่ถูกต้อง'),
  qty: z.number().int().min(1).max(50),
  consent: z.literal(true),
  turnstileToken: z.string().min(1).max(2048),
});
export type CreateTicketHold = z.infer<typeof CreateTicketHoldSchema>;

export const TicketHoldSchema = z.object({
  id: UuidSchema,
  eventId: UuidSchema,
  qty: z.number().int(),
  unitPrice: MoneySchema,
  amount: MoneySchema,
  qrPayload: z.string(),
  expiresAt: IsoDateTimeSchema,
  status: z.enum(['held', 'paid', 'rejected']),
});
export type TicketHold = z.infer<typeof TicketHoldSchema>;

/** HOLD_LIMIT (409, PS2): which cap stopped the hold and how many seats it still allows. */
export const HoldLimitDataSchema = z.object({
  reason: z.enum(['per_order', 'per_phone', 'rate']),
  remaining: z.number().int().min(0),
});
export type HoldLimitData = z.infer<typeof HoldLimitDataSchema>;

/** SOLD_OUT (409, PS6): seats still free now. */
export const SoldOutDataSchema = z.object({ available: z.number().int().min(0) });
export type SoldOutData = z.infer<typeof SoldOutDataSchema>;

/* ---------- Slip → issue ---------- */

export const TicketSlipSchema = VerifySlipSchema;
export type TicketSlip = z.infer<typeof TicketSlipSchema>;

export const TicketViewSchema = z.object({
  shortCode: z.string(),
  checkedInAt: IsoDateTimeSchema.nullable(),
});
export type TicketView = z.infer<typeof TicketViewSchema>;

/** Slip 200 body (Q5): the first ticket's link token opens the whole purchase. */
export const TicketPurchaseSchema = z.object({
  holdId: UuidSchema,
  eTicketToken: z.string(),
  tickets: z.array(TicketViewSchema),
});
export type TicketPurchase = z.infer<typeof TicketPurchaseSchema>;

/** GET /public/tickets/:token — no phone. */
export const PublicETicketSchema = z.object({
  event: z.object({
    id: UuidSchema,
    title: z.string(),
    startsAt: IsoDateTimeSchema,
    endsAt: IsoDateTimeSchema,
    posterUrl: z.string().nullable(),
  }),
  buyerName: z.string(),
  tickets: z.array(TicketViewSchema),
});
export type PublicETicket = z.infer<typeof PublicETicketSchema>;

/* ---------- Door ---------- */

/** Codes are unique per event only, so the door names its event (Q4). */
export const TicketCheckInSchema = z.strictObject({
  eventId: UuidSchema,
  code: TicketCodeSchema,
});
export type TicketCheckIn = z.infer<typeof TicketCheckInSchema>;

/** PS5: "ใบที่ position / holdQty", plus the purchase's other unused codes. */
export const TicketCheckInResultSchema = z.object({
  shortCode: z.string(),
  buyerName: z.string(),
  position: z.number().int(),
  holdQty: z.number().int(),
  checkedInAt: IsoDateTimeSchema,
  otherUnused: z.array(z.string()),
});
export type TicketCheckInResult = z.infer<typeof TicketCheckInResultSchema>;

/** TICKET_USED (409): "เช็กอิน 20:14 โดย แนน". */
export const TicketUsedDataSchema = z.object({
  checkedInAt: IsoDateTimeSchema,
  checkedInByName: z.string().nullable(),
});
export type TicketUsedData = z.infer<typeof TicketUsedDataSchema>;

/** TICKET_WRONG_EVENT (409, DR-068): the latest other event holding the code — "Vinyl Night vol.2 · ส. 14 พ.ย. 2569". */
export const TicketWrongEventDataSchema = z.object({
  eventTitle: z.string(),
  startsAt: IsoDateTimeSchema,
});
export type TicketWrongEventData = z.infer<typeof TicketWrongEventDataSchema>;

export const TicketSearchQuerySchema = z.object({
  eventId: UuidSchema,
  q: z.string().trim().min(2).max(50),
});
export type TicketSearchQuery = z.infer<typeof TicketSearchQuerySchema>;

export const TicketSearchRowSchema = z.object({
  shortCode: z.string(),
  buyerName: z.string(),
  phoneLast4: z.string().nullable(),
  checkedInAt: IsoDateTimeSchema.nullable(),
});
export type TicketSearchRow = z.infer<typeof TicketSearchRowSchema>;

export const TicketSearchListSchema = z.array(TicketSearchRowSchema);
export type TicketSearchList = z.infer<typeof TicketSearchListSchema>;

/** DR-068: the door counter "เข้างาน / ขาย 72 / 80" (GET /tickets/door-summary). */
export const TicketDoorSummaryQuerySchema = z.object({
  eventId: UuidSchema,
});
export type TicketDoorSummaryQuery = z.infer<typeof TicketDoorSummaryQuerySchema>;

export const TicketDoorSummarySchema = z.object({
  sold: z.number().int().nonnegative(),
  checkedIn: z.number().int().nonnegative(),
});
export type TicketDoorSummary = z.infer<typeof TicketDoorSummarySchema>;

/* ---------- Owner report (GET /events/:id/tickets/report) ---------- */

/**
 * BRIEF-143 P-5: sold vs checked in, ticket income, buyers and the hold / slip summary.
 * `revenueByPrice`: paid seats per price, ascending ("30 early bird × ฿250.00 + 50 × ฿300.00").
 * `buyers`: paid holds, paidAt desc; phone last 4 only, null once purged (PS7); `earlyBird` = consent before
 * `early_bird_until`. `holds.paidLate` = slip after expiry; `rejectedLate` = a late slip on a full event (BRIEF-142 P-3.4).
 */
export const TicketReportSchema = z.object({
  eventId: UuidSchema,
  capacity: z.number().int().nullable(),
  sold: z.number().int(),
  checkedIn: z.number().int(),
  notArrived: z.number().int(),
  revenue: MoneySchema,
  revenueByPrice: z.array(z.object({ unitPrice: MoneySchema, qty: z.number().int() })),
  buyers: z.array(
    z.object({
      buyerName: z.string(),
      phoneLast4: z.string().nullable(),
      qty: z.number().int(),
      paidAt: IsoDateTimeSchema,
      earlyBird: z.boolean(),
      checkedIn: z.number().int(),
    }),
  ),
  holds: z.object({
    total: z.number().int(),
    paid: z.number().int(),
    paidSeats: z.number().int(),
    paidLate: z.number().int(),
    expiredUnpaid: z.number().int(),
    rejectedLate: z.number().int(),
  }),
});
export type TicketReport = z.infer<typeof TicketReportSchema>;
