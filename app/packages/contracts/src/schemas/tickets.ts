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
