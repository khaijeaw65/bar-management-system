import { z } from 'zod';
import { IsoDateTimeSchema, MoneySchema, UuidSchema } from './common.js';

// Shift close + reconciliation (features/shift-cash-close, BRIEF-117 P-1). No cash drawer:
// money is split by how it was confirmed, and a closed shift's summary is a snapshot (I-2).

export const SHIFT_MAX_PERIOD_DAYS = 92;
const DAY_MS = 24 * 3600 * 1000;

// Same shape as the reports business date (reports.ts keeps its own unexported).
const ShiftDateSchema = z.iso.date({ message: 'วันที่ต้องเป็นรูปแบบ YYYY-MM-DD' });

export const ShiftStatusSchema = z.enum(['open', 'closed']);
export type ShiftStatus = z.infer<typeof ShiftStatusSchema>;

export const ShiftSchema = z.object({
  id: UuidSchema,
  businessDate: ShiftDateSchema,
  /** Previous shift's close, or this shift's open when there is none (contiguous windows). */
  windowStart: IsoDateTimeSchema,
  openedAt: IsoDateTimeSchema,
  openedByName: z.string(),
  closedAt: IsoDateTimeSchema.nullable(),
  closedByName: z.string().nullable(),
  reviewedAt: IsoDateTimeSchema.nullable(),
  reviewedByName: z.string().nullable(),
  note: z.string().nullable(),
  status: ShiftStatusSchema,
});
export type Shift = z.infer<typeof ShiftSchema>;

export const ShiftSummarySchema = z.object({
  transferVerified: MoneySchema,
  transferManual: MoneySchema,
  cash: MoneySchema,
  total: MoneySchema,
  manualCount: z.number().int().min(0),
  manualUnchecked: z.number().int().min(0),
});
export type ShiftSummary = z.infer<typeof ShiftSummarySchema>;

export const PaymentCheckSchema = z.object({
  byName: z.string(),
  at: IsoDateTimeSchema,
  note: z.string().nullable(),
});
export type PaymentCheck = z.infer<typeof PaymentCheckSchema>;

export const HandConfirmedItemSchema = z.object({
  paymentId: UuidSchema,
  tableLabel: z.string(),
  amount: MoneySchema,
  confirmedByName: z.string().nullable(),
  confirmedAt: IsoDateTimeSchema,
  reason: z.string().nullable(),
  note: z.string().nullable(),
  checked: PaymentCheckSchema.nullable(),
});
export type HandConfirmedItem = z.infer<typeof HandConfirmedItemSchema>;

export const OpenTabSchema = z.object({
  visitId: UuidSchema,
  tableLabel: z.string(),
  openedAt: IsoDateTimeSchema,
});
export type OpenTab = z.infer<typeof OpenTabSchema>;

export const CurrentShiftSchema = z.object({
  shift: ShiftSchema,
  summary: ShiftSummarySchema,
  handConfirmed: z.array(HandConfirmedItemSchema),
  openTabs: z.array(OpenTabSchema),
});
export type CurrentShift = z.infer<typeof CurrentShiftSchema>;

/** Live visits at close (DR-065); null while the shift is open or for a shift closed before the column existed. */
const OpenTabCountSchema = z.number().int().min(0).nullable();

export const ShiftDetailSchema = z.object({
  shift: ShiftSchema,
  summary: ShiftSummarySchema,
  handConfirmed: z.array(HandConfirmedItemSchema),
  openTabCount: OpenTabCountSchema,
});
export type ShiftDetail = z.infer<typeof ShiftDetailSchema>;

export const ShiftListItemSchema = ShiftSchema.extend({ summary: ShiftSummarySchema, openTabCount: OpenTabCountSchema });
export type ShiftListItem = z.infer<typeof ShiftListItemSchema>;

export const ShiftListSchema = z.object({ items: z.array(ShiftListItemSchema) });
export type ShiftList = z.infer<typeof ShiftListSchema>;

const ShiftNoteBodySchema = z.object({
  note: z.string().trim().min(1, 'กรุณากรอกหมายเหตุ').max(500, 'หมายเหตุยาวเกิน 500 ตัวอักษร').optional(),
});

export const OpenShiftBodySchema = ShiftNoteBodySchema;
export type OpenShiftBody = z.infer<typeof OpenShiftBodySchema>;

export const CheckPaymentBodySchema = ShiftNoteBodySchema;
export type CheckPaymentBody = z.infer<typeof CheckPaymentBodySchema>;

export const ReviewShiftBodySchema = ShiftNoteBodySchema;
export type ReviewShiftBody = z.infer<typeof ReviewShiftBodySchema>;

function checkShiftPeriod(value: { from: string; to: string }, context: z.RefinementCtx): void {
  const days = (Date.parse(value.to) - Date.parse(value.from)) / DAY_MS + 1;
  if (days < 1) {
    context.addIssue({ code: 'custom', path: ['to'], message: 'วันสิ้นสุดต้องไม่ก่อนวันเริ่มต้น' });
    return;
  }
  if (days > SHIFT_MAX_PERIOD_DAYS) {
    context.addIssue({ code: 'custom', path: ['to'], message: `ช่วงเวลาต้องไม่เกิน ${SHIFT_MAX_PERIOD_DAYS} วัน` });
  }
}

/** `GET /shifts?from&to` — business dates, both required, at most 92 days (NEST-53). */
export const ShiftListQuerySchema = z
  .object({ from: ShiftDateSchema, to: ShiftDateSchema })
  .superRefine(checkShiftPeriod);
export type ShiftListQuery = z.infer<typeof ShiftListQuerySchema>;

/** `SHIFT_ALREADY_OPEN` 409 data: who holds the open shift. */
export const ShiftAlreadyOpenDataSchema = z.object({
  details: z.object({
    shiftId: UuidSchema,
    openedByName: z.string(),
    openedAt: IsoDateTimeSchema,
  }),
});
export type ShiftAlreadyOpenData = z.infer<typeof ShiftAlreadyOpenDataSchema>;

/** `POST /shifts/current/restock-checklist` body (BRIEF-128 P-1): 1–200 distinct stock item ids. */
export const RestockChecklistBodySchema = z.object({
  itemIds: z
    .array(UuidSchema)
    .min(1, 'เลือกอย่างน้อย 1 รายการ')
    .max(200, 'เลือกได้ไม่เกิน 200 รายการ')
    .refine((ids) => new Set(ids).size === ids.length, 'มีรายการซ้ำ'),
});
export type RestockChecklistBody = z.infer<typeof RestockChecklistBodySchema>;

/** Ids only, in the body's order: sent now vs already on the reorder list (open request). */
export const RestockChecklistResultSchema = z.object({
  requested: z.array(UuidSchema),
  alreadyRequested: z.array(UuidSchema),
});
export type RestockChecklistResult = z.infer<typeof RestockChecklistResultSchema>;
