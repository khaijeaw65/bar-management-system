import { z } from 'zod';
import { IsoDateTimeSchema, MoneySchema, UuidSchema } from './common.js';
import { SignedMoneySchema } from './stock.js';

// Events + reservations E① (BRIEF-093 P-5…P-8, P-11). Money is a 2-decimal string on the way out.

const MoneyInputSchema = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, 'จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง');
const ImageKeySchema = z.string().min(1, 'รูปไม่ถูกต้อง').max(500, 'รูปไม่ถูกต้อง');
const UrlInputSchema = z.url('ลิงก์ไม่ถูกต้อง').max(500, 'ลิงก์ยาวเกิน 500 ตัวอักษร');
const SALE_CAP_MESSAGE = 'ใส่ได้ 1–50 ใบ';
const SaleCapSchema = z.number().int(SALE_CAP_MESSAGE).min(1, SALE_CAP_MESSAGE).max(50, SALE_CAP_MESSAGE);
const CAPACITY_MESSAGE = 'จำนวนที่นั่งต้องเป็น 1–10000';
const CapacitySchema = z.number().int(CAPACITY_MESSAGE).min(1, CAPACITY_MESSAGE).max(10000, CAPACITY_MESSAGE);
const ClockSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'เวลาต้องเป็นรูปแบบ HH:MM');

// `kind` drives behaviour (R19): `private` rows come only from a confirmed whole-bar booking (E④).
export const EventKindSchema = z.enum(['ticketed', 'open', 'private']);
export type EventKind = z.infer<typeof EventKindSchema>;

export const WritableEventKindSchema = z.enum(['ticketed', 'open'], 'ประเภทอีเวนต์ต้องเป็นขายตั๋วหรือเข้าฟรี');

export const EventStatusSchema = z.enum(['draft', 'published', 'cancelled']);
export type EventStatus = z.infer<typeof EventStatusSchema>;

/* ---------- Categories (R19) ---------- */

const CategoryNameSchema = z.string().trim().min(1, 'กรุณากรอกชื่อหมวด').max(50, 'ชื่อหมวดยาวเกิน 50 ตัวอักษร');

export const EventCategorySchema = z.object({
  id: UuidSchema,
  name: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
});
export type EventCategory = z.infer<typeof EventCategorySchema>;

export const EventCategoryListSchema = z.array(EventCategorySchema);
export type EventCategoryList = z.infer<typeof EventCategoryListSchema>;

export const CreateEventCategorySchema = z.strictObject({ name: CategoryNameSchema });
export type CreateEventCategory = z.infer<typeof CreateEventCategorySchema>;

export const UpdateEventCategorySchema = z.strictObject({
  name: CategoryNameSchema.optional(),
  sortOrder: z.number().int('ลำดับต้องเป็นจำนวนเต็ม').min(0, 'ลำดับต้องไม่ติดลบ').max(999, 'ลำดับต้องไม่เกิน 999').optional(),
  isActive: z.boolean().optional(),
});
export type UpdateEventCategory = z.infer<typeof UpdateEventCategorySchema>;

/* ---------- Events (P-5) ---------- */

/**
 * The whole form, for create and PATCH alike. The sale keys (BRIEF-140 P-4) are optional: absent on PATCH
 * keeps the stored value, absent on create means none (caps: the DB defaults 6 / 10). The cross-field sale
 * rules need the stored row, so the server checks them on the merged values.
 */
export const EventWriteSchema = z
  .strictObject({
    kind: WritableEventKindSchema,
    categoryId: UuidSchema.nullable(),
    title: z.string().trim().min(1, 'กรุณากรอกชื่ออีเวนต์').max(200, 'ชื่ออีเวนต์ยาวเกิน 200 ตัวอักษร'),
    // `tmp/…` attaches a new upload · the event's stored key keeps it · null removes it.
    posterKey: ImageKeySchema.nullable(),
    description: z.string().trim().max(2000, 'รายละเอียดยาวเกิน 2000 ตัวอักษร').nullable(),
    startsAt: IsoDateTimeSchema,
    endsAt: IsoDateTimeSchema,
    performer: z.string().trim().max(200, 'ชื่อศิลปินยาวเกิน 200 ตัวอักษร').nullable(),
    performerFee: MoneyInputSchema.nullable(),
    ticketPrice: MoneyInputSchema.nullable().optional(),
    earlyBirdPrice: MoneyInputSchema.nullable().optional(),
    earlyBirdUntil: IsoDateTimeSchema.nullable().optional(),
    capacity: CapacitySchema.nullable().optional(),
    maxPerOrder: SaleCapSchema.optional(),
    maxPerPhone: SaleCapSchema.optional(),
  })
  .refine((event) => Date.parse(event.endsAt) > Date.parse(event.startsAt), {
    message: 'เวลาจบต้องหลังเวลาเริ่ม',
    path: ['endsAt'],
  });
export type EventWrite = z.infer<typeof EventWriteSchema>;

export const EventSchema = z.object({
  id: UuidSchema,
  kind: EventKindSchema,
  categoryId: UuidSchema.nullable(),
  categoryName: z.string().nullable(),
  title: z.string(),
  posterKey: z.string().nullable(),
  posterUrl: z.string().nullable(),
  description: z.string().nullable(),
  startsAt: IsoDateTimeSchema,
  endsAt: IsoDateTimeSchema,
  performer: z.string().nullable(),
  performerFee: MoneySchema.nullable(),
  status: EventStatusSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  ticketPrice: MoneySchema.nullable(),
  earlyBirdPrice: MoneySchema.nullable(),
  earlyBirdUntil: IsoDateTimeSchema.nullable(),
  capacity: z.number().int().nullable(),
  maxPerOrder: z.number().int(),
  maxPerPhone: z.number().int(),
  // Tickets issued, and seats in unexpired `held` holds (T3: no expiry job).
  ticketsSold: z.number().int().min(0),
  ticketsHeld: z.number().int().min(0),
});
export type Event = z.infer<typeof EventSchema>;

/** VALIDATION_ERROR when seats would drop below tickets sold + seats held right now (BRIEF-140 P-4). */
export const CapacityBelowSoldDataSchema = z.object({
  field: z.literal('capacity'),
  minimum: z.number().int().min(0),
  sold: z.number().int().min(0),
  held: z.number().int().min(0),
});
export type CapacityBelowSoldData = z.infer<typeof CapacityBelowSoldDataSchema>;

export const EventListSchema = z.array(EventSchema);
export type EventList = z.infer<typeof EventListSchema>;

export const EventListQuerySchema = z.object({ status: EventStatusSchema.optional() });
export type EventListQuery = z.infer<typeof EventListQuerySchema>;

/* ---------- Venue profile (P-6, P-10) ---------- */

export const VenueHoursDaySchema = z.strictObject({ open: ClockSchema, close: ClockSchema, closed: z.boolean() });
export type VenueHoursDay = z.infer<typeof VenueHoursDaySchema>;

export const VenueHoursSchema = z.strictObject({
  mon: VenueHoursDaySchema,
  tue: VenueHoursDaySchema,
  wed: VenueHoursDaySchema,
  thu: VenueHoursDaySchema,
  fri: VenueHoursDaySchema,
  sat: VenueHoursDaySchema,
  sun: VenueHoursDaySchema,
});
export type VenueHours = z.infer<typeof VenueHoursSchema>;

export const VenueSocialsSchema = z.strictObject({
  instagram: UrlInputSchema.optional(),
  facebook: UrlInputSchema.optional(),
});
export type VenueSocials = z.infer<typeof VenueSocialsSchema>;

const venueProfileFields = {
  name: z.string().trim().min(1, 'กรุณากรอกชื่อร้าน').max(200, 'ชื่อร้านยาวเกิน 200 ตัวอักษร'),
  tagline: z.string().trim().max(200, 'คำโปรยยาวเกิน 200 ตัวอักษร').nullable(),
  aboutText: z.string().trim().max(2000, 'ข้อความแนะนำร้านยาวเกิน 2000 ตัวอักษร').nullable(),
  address: z.string().trim().max(500, 'ที่อยู่ยาวเกิน 500 ตัวอักษร').nullable(),
  mapUrl: UrlInputSchema.nullable(),
  phone: z.string().regex(/^[0-9+\- ]{6,20}$/, 'เบอร์โทรไม่ถูกต้อง').nullable(),
  lineOaUrl: UrlInputSchema.nullable(),
  email: z.email('อีเมลไม่ถูกต้อง').max(200, 'อีเมลยาวเกิน 200 ตัวอักษร').nullable(),
  socials: VenueSocialsSchema.nullable(),
  hours: VenueHoursSchema.nullable(),
  gettingHereNote: z.string().trim().max(1000, 'วิธีเดินทางยาวเกิน 1000 ตัวอักษร').nullable(),
  privacyNotice: z.string().trim().max(5000, 'ประกาศความเป็นส่วนตัวยาวเกิน 5000 ตัวอักษร').nullable(),
};

/** `PUT /venue-profile` — the whole form; every key required, all but `name` nullable. */
export const VenueProfileWriteSchema = z.strictObject({
  ...venueProfileFields,
  coverPhotoKey: ImageKeySchema.nullable(),
  depositPerHead: MoneyInputSchema.nullable(),
  bookingShowBeforeMin: z.number().int('ต้องเป็นจำนวนเต็ม').min(0, 'ต้องไม่ติดลบ').max(720, 'ต้องไม่เกิน 720 นาที'),
  bookingHorizonMonths: z.number().int('ต้องเป็นจำนวนเต็ม').min(1, 'อย่างน้อย 1 เดือน').max(12, 'ไม่เกิน 12 เดือน'),
});
export type VenueProfileWrite = z.infer<typeof VenueProfileWriteSchema>;

// `url` is null when signing fails: a photo is decoration and never fails a read.
export const VenuePhotoSchema = z.object({ id: UuidSchema, url: z.string().nullable(), sortOrder: z.number().int() });
export type VenuePhoto = z.infer<typeof VenuePhotoSchema>;

export const VenueProfileSchema = z.object({
  name: z.string(),
  tagline: z.string().nullable(),
  aboutText: z.string().nullable(),
  coverPhotoKey: z.string().nullable(),
  coverPhotoUrl: z.string().nullable(),
  address: z.string().nullable(),
  mapUrl: z.string().nullable(),
  phone: z.string().nullable(),
  lineOaUrl: z.string().nullable(),
  email: z.string().nullable(),
  socials: VenueSocialsSchema.nullable(),
  hours: VenueHoursSchema.nullable(),
  gettingHereNote: z.string().nullable(),
  privacyNotice: z.string().nullable(),
  photos: z.array(VenuePhotoSchema),
  depositPerHead: MoneySchema.nullable(),
  bookingShowBeforeMin: z.number().int(),
  bookingHorizonMonths: z.number().int(),
});
export type VenueProfile = z.infer<typeof VenueProfileSchema>;

export const AddVenuePhotoSchema = z.strictObject({ key: ImageKeySchema });
export type AddVenuePhoto = z.infer<typeof AddVenuePhotoSchema>;

export const RemovedVenuePhotoSchema = z.object({ id: UuidSchema });
export type RemovedVenuePhoto = z.infer<typeof RemovedVenuePhotoSchema>;

/** `PUT /venue-profile/photos/order` (DR-055) — every active photo id, in the new order. */
export const ReorderVenuePhotosSchema = z.strictObject({ ids: z.array(UuidSchema).max(8, 'ใส่รูปได้ไม่เกิน 8 รูป') });
export type ReorderVenuePhotos = z.infer<typeof ReorderVenuePhotosSchema>;

export const VenuePhotoListSchema = z.array(VenuePhotoSchema);
export type VenuePhotoList = z.infer<typeof VenuePhotoListSchema>;

/* ---------- Public reads (P-7, P-8) — no keys, no staff-only settings, no audit fields ---------- */

export const PublicVenueSchema = z.object({
  name: z.string(),
  tagline: z.string().nullable(),
  aboutText: z.string().nullable(),
  coverPhotoUrl: z.string().nullable(),
  address: z.string().nullable(),
  mapUrl: z.string().nullable(),
  phone: z.string().nullable(),
  lineOaUrl: z.string().nullable(),
  email: z.string().nullable(),
  socials: VenueSocialsSchema.nullable(),
  hours: VenueHoursSchema.nullable(),
  gettingHereNote: z.string().nullable(),
  privacyNotice: z.string().nullable(),
  photos: z.array(z.object({ id: UuidSchema, url: z.string() })),
  bookingHorizonMonths: z.number().int(),
});
export type PublicVenue = z.infer<typeof PublicVenueSchema>;

/**
 * DR-066 A (BRIEF-141 P-8): what the buy page shows before a hold. `available` = capacity − tickets issued −
 * seats in unexpired holds, never below 0; it may be up to 60 s old (the list is cached) — the hold's
 * SOLD_OUT { available } is the real seat check (PS6).
 */
export const PublicTicketSaleSchema = z.object({
  price: MoneySchema,
  earlyBirdPrice: MoneySchema.nullable(),
  earlyBirdUntil: IsoDateTimeSchema.nullable(),
  maxPerOrder: z.number().int(),
  maxPerPhone: z.number().int(),
  available: z.number().int().min(0),
});
export type PublicTicketSale = z.infer<typeof PublicTicketSaleSchema>;

export const PublicEventSchema = z.object({
  id: UuidSchema,
  kind: EventKindSchema,
  categoryName: z.string().nullable(),
  title: z.string(),
  posterUrl: z.string().nullable(),
  description: z.string().nullable(),
  startsAt: IsoDateTimeSchema,
  endsAt: IsoDateTimeSchema,
  performer: z.string().nullable(),
  /** null when the event is not on sale: not ticketed, or no price or capacity yet. */
  sale: PublicTicketSaleSchema.nullable(),
});
export type PublicEvent = z.infer<typeof PublicEventSchema>;

export const PublicEventListSchema = z.array(PublicEventSchema);
export type PublicEventList = z.infer<typeof PublicEventListSchema>;

export const WholeBarAvailabilityQuerySchema = z.object({
  month: z.string('กรุณาระบุเดือน').regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'เดือนต้องเป็นรูปแบบ YYYY-MM'),
});
export type WholeBarAvailabilityQuery = z.infer<typeof WholeBarAvailabilityQuerySchema>;

export const WholeBarAvailabilitySchema = z.object({
  month: z.string(),
  closedDates: z.array(z.string()),
});
export type WholeBarAvailability = z.infer<typeof WholeBarAvailabilitySchema>;

/** `RESERVATION_NOT_OPEN` error data (design PS — both reasons now; E④ uses `not_pending`). */
export const ReservationNotOpenDataSchema = z.object({ reason: z.enum(['beyond_horizon', 'not_pending']) });
export type ReservationNotOpenData = z.infer<typeof ReservationNotOpenDataSchema>;

/* ---------- Event night report E⑧ (BRIEF-109 P-7) ---------- */

export const EventReportWeekSchema = z.object({
  /** Bangkok calendar date of the moved start. */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  revenue: MoneySchema.nullable(),
  skipped: z.enum(['event', 'before_first_sale']).nullable(),
});
export type EventReportWeek = z.infer<typeof EventReportWeekSchema>;

export const EventReportSchema = z.object({
  eventId: UuidSchema,
  startsAt: IsoDateTimeSchema,
  endsAt: IsoDateTimeSchema,
  revenue: MoneySchema,
  performerFee: MoneySchema,
  baseline: z.object({
    average: MoneySchema.nullable(),
    weeksUsed: z.number().int().min(0).max(4),
    weeks: z.array(EventReportWeekSchema),
  }),
  vsBaseline: SignedMoneySchema.nullable(),
  vsBaselinePercent: z.string().regex(/^-?\d+\.\d$/).nullable(),
  netAfterPerformer: SignedMoneySchema.nullable(),
  openBills: z.number().int().nonnegative(),
  final: z.boolean(),
});
export type EventReport = z.infer<typeof EventReportSchema>;

/** `EVENT_REPORT_UNAVAILABLE` error data. */
export const EventReportUnavailableDataSchema = z.object({ reason: z.enum(['draft', 'cancelled', 'not_started']) });
export type EventReportUnavailableData = z.infer<typeof EventReportUnavailableDataSchema>;
