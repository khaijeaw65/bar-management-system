import {
  CreateTicketHoldSchema,
  ReservationRequestWriteSchema,
  TicketSlipSchema,
  type PublicETicket,
  type PublicEvent,
  type PublicVenue,
  type ReservationRequestReceipt,
  type ReservationRequestWrite,
  type TicketHold,
  type TicketPurchase,
  type VenueHours,
} from "@bar/contracts";
import { delay, http, HttpResponse } from "msw";
import { z } from "zod";
import { businessToday } from "@/lib/utils/business-date";

// BRIEF-150 P-10: the four public routes as E① / E③ serve them (public.controller.ts, public-requests.controller.ts,
// reservation-request.service.ts, reservation-errors.ts). Controls live in sessionStorage "mock-public-site", read on
// every request, so a spec sets them before the page loads and can clear them before a retry.
const PublicRefusalSchema = z.enum([
  "BOT_CHECK_FAILED",
  "RESERVATION_CONFLICT",
  "RATE_LIMITED",
  "RESERVATION_NOT_OPEN",
  "VALIDATION_ERROR",
  "INTERNAL_ERROR",
]);
export type PublicRefusal = z.infer<typeof PublicRefusalSchema>;

// BRIEF-146 P-10: the three ticket routes as T② / T③ serve them (public-tickets.controller.ts, ticket-errors.ts).
const TICKET_REFUSALS = {
  BOT_CHECK_FAILED: [403, "ยืนยันว่าไม่ใช่บอทไม่สำเร็จ ลองใหม่อีกครั้ง"],
  HOLD_LIMIT: [409, "เกินจำนวนที่ซื้อได้"],
  RATE_LIMITED: [429, "ส่งคำขอบ่อยเกินไป"],
  SOLD_OUT: [409, "ตั๋วไม่พอ"],
  RESERVATION_CONFLICT: [409, "คืนนั้นมีการเหมาร้านแล้ว — ขายตั๋วไม่ได้"],
  VALIDATION_ERROR: [400, "ข้อมูลการซื้อไม่ถูกต้อง"],
  HOLD_EXPIRED_SOLD_OUT: [409, "ที่เต็มแล้ว — ออกตั๋วไม่ได้ กรุณาติดต่อร้านเพื่อคืนเงิน"],
  SLIP_ALREADY_USED: [409, "สลิปนี้ใช้แล้ว"],
  SLIP_AMOUNT_MISMATCH: [422, "ยอดในสลิปไม่ตรง — ติดต่อร้าน"],
  SLIP_INVALID: [422, "อ่านสลิปไม่ได้ — สแกนใหม่หรือถ่ายรูป"],
  SLIP_PENDING: [409, "สลิปกรุงเทพฯ ยังไม่พร้อม — รอ 5 นาทีแล้วสแกนใหม่"],
  SLIP_SERVICE_UNAVAILABLE: [503, "ตรวจสลิปไม่ได้ชั่วคราว"],
  SLIP_WRONG_RECEIVER: [422, "โอนเข้าบัญชีอื่น"],
  SLIP_RECEIVER_UNCLEAR: [422, "ตรวจบัญชีรับไม่ชัด — ยืนยันด้วยตนเอง"],
  NOT_FOUND: [404, "ไม่พบรายการซื้อตั๋ว"],
  INTERNAL_ERROR: [500, "Internal server error"],
} as const;

const TicketRefusalSchema = z.object({
  code: z.enum(Object.keys(TICKET_REFUSALS) as (keyof typeof TICKET_REFUSALS)[]),
  data: z.record(z.string(), z.unknown()).optional(),
  retryAfter: z.number().int().min(1).optional(),
});
type TicketRefusal = z.infer<typeof TicketRefusalSchema>;

const PublicSiteControlsSchema = z.object({
  noEvents: z.literal(true).optional(),
  noClosedDates: z.literal(true).optional(),
  venueDown: z.literal(true).optional(),
  eventsDown: z.literal(true).optional(),
  // BRIEF-152 P-8: the venue with every day closed, with no hours at all, and with a mixed-case name.
  noHours: z.literal(true).optional(),
  noHoursNull: z.literal(true).optional(),
  mixedCaseName: z.literal(true).optional(),
  requestRefusal: PublicRefusalSchema.optional(),
  refusalTimes: z.number().int().min(1).optional(),
  /** Answers every hold / slip until the control is cleared. */
  holdRefusal: TicketRefusalSchema.optional(),
  slipRefusal: TicketRefusalSchema.optional(),
  eventsFail: z.literal(true).optional(),
  eventsDelayMs: z.number().int().min(1).optional(),
  slipDelayMs: z.number().int().min(1).optional(),
});
export type PublicSiteControls = z.infer<typeof PublicSiteControlsSchema>;

const STORAGE_KEY = "mock-public-site";
const POST_DELAY_MS = 500;
// The server's business day ends at the venue cut-off (mock venue settings, handlers.ts).
const CUTOFF = "06:00";
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

const photoId = (n: number) => `c1500000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const publicEventId = (n: number) => `e1500000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const day = (open: string, close: string) => ({ open, close, closed: false });

export const publicVenueFixture: PublicVenue = {
  name: "THE LOFT BAR",
  tagline: "บาร์เคาน์เตอร์เล็ก ๆ ในซอยอารีย์ · ดนตรีสดคืนพฤหัสถึงเสาร์",
  aboutText:
    "เคาน์เตอร์ 12 ที่ + โต๊ะ 6 ตัว · ค็อกเทลคลาสสิกกับวิสกี้ญี่ปุ่น\nดนตรีสดทุกคืนพฤหัสถึงเสาร์ ตั้งแต่สามทุ่ม",
  coverPhotoUrl: "/mock/public-cover.jpg",
  address: "88/12 ซ.อารีย์ 4 พญาไท กรุงเทพฯ",
  mapUrl: "https://maps.google.com/?q=The+Loft+Bar+Ari",
  phone: "0812340000",
  lineOaUrl: "https://line.me/R/ti/p/@theloftbar",
  email: "hello@theloftbar.example",
  socials: { instagram: "https://instagram.com/theloftbar", facebook: "https://facebook.com/theloftbar.ari" },
  hours: {
    mon: { open: "18:00", close: "01:00", closed: true },
    tue: day("18:00", "01:00"),
    wed: day("18:00", "01:00"),
    thu: day("18:00", "02:00"),
    fri: day("18:00", "02:00"),
    sat: day("18:00", "02:00"),
    sun: day("18:00", "02:00"),
  },
  gettingHereNote: "BTS อารีย์ ทางออก 3 เดิน 6 นาที · ลานจอดซอยอารีย์ 4",
  privacyNotice: "ร้านเก็บชื่อและเบอร์โทรเพื่อติดต่อเรื่องการจองเท่านั้น\nเบอร์โทรถูกลบภายใน 30 วันหลังวันจอง",
  // Rev 3: six demo photos; the locked spec counts 8 entries, so entries 7 and 8 reuse photos 1 and 2.
  photos: Array.from({ length: 8 }, (_, index) => ({ id: photoId(index + 1), url: `/mock/public-photo-${(index % 6) + 1}.jpg` })),
  bookingHorizonMonths: 6,
};

const shut = { open: "18:00", close: "02:00", closed: true };
const closedWeek: VenueHours = { mon: shut, tue: shut, wed: shut, thu: shut, fri: shut, sat: shut, sun: shut };

export const publicEventsFixture: PublicEvent[] = [
  {
    id: publicEventId(1),
    kind: "open",
    categoryName: "ดนตรีสด",
    title: "Acoustic Thursday",
    posterUrl: "/mock/poster-1.jpg",
    description: "อะคูสติกเบา ๆ ริมเคาน์เตอร์",
    startsAt: "2026-12-10T14:00:00.000Z",
    endsAt: "2026-12-10T17:00:00.000Z",
    performer: "Fon & Pete",
    sale: null,
  },
  {
    id: publicEventId(2),
    kind: "ticketed",
    categoryName: "DJ",
    title: "Vinyl Night vol.3",
    posterUrl: "/mock/poster-2.jpg",
    description: "แผ่นเสียงล้วนทั้งคืน",
    startsAt: "2026-12-12T13:00:00.000Z",
    endsAt: "2026-12-12T18:00:00.000Z",
    performer: null,
    sale: { price: "300.00", earlyBirdPrice: null, earlyBirdUntil: null, maxPerOrder: 6, maxPerPhone: 6, available: 8 },
  },
  {
    id: publicEventId(3),
    kind: "open",
    categoryName: "ดูบอล",
    title: "ดูบอลคืนดึก",
    posterUrl: null,
    description: null,
    startsAt: "2026-12-15T19:45:00.000Z",
    endsAt: "2026-12-15T22:00:00.000Z",
    performer: null,
    sale: null,
  },
];

const closedDatesByMonth: Record<string, string[]> = {
  "2026-12": ["2026-12-19"],
  "2027-01": ["2027-01-16", "2027-01-23"],
};

// ---------- controls ----------

function readControls(): PublicSiteControls {
  const stored = typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(STORAGE_KEY);
  return stored === null ? {} : PublicSiteControlsSchema.parse(JSON.parse(stored));
}

function writeControls(controls: PublicSiteControls): void {
  if (typeof sessionStorage !== "undefined") sessionStorage.setItem(STORAGE_KEY, JSON.stringify(controls));
}

/** The refusal for this POST, if any; uses up one of `refusalTimes` (default one). */
function takeRefusal(): PublicRefusal | undefined {
  const controls = readControls();
  const refusal = controls.requestRefusal;
  if (refusal === undefined) return undefined;
  const left = (controls.refusalTimes ?? 1) - 1;
  const rest = { ...controls };
  delete rest.requestRefusal;
  delete rest.refusalTimes;
  writeControls(left > 0 ? { ...rest, requestRefusal: refusal, refusalTimes: left } : rest);
  return refusal;
}

export function resetPublicSite(): void {
  holdsByKey.clear();
  if (typeof sessionStorage !== "undefined") sessionStorage.removeItem(STORAGE_KEY);
}

/** The venue as the controls shape it. */
function venue({ noHours, noHoursNull, mixedCaseName }: PublicSiteControls): PublicVenue {
  const named = mixedCaseName ? { ...publicVenueFixture, name: "The Loft Bar" } : publicVenueFixture;
  if (noHoursNull) return { ...named, hours: null };
  return noHours ? { ...named, hours: closedWeek } : named;
}

// ---------- rules ----------

// Own helper: importing handlers.ts's json() would make an import cycle (inventory.ts note).
function json(data: unknown, status = 200, code = "", message: string | string[] = "success") {
  return HttpResponse.json({ status, code, message, data }, { status });
}

const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
const today = () => businessToday(new Date(), CUTOFF);
const bangkokDate = (iso: string) => businessToday(new Date(iso), "00:00");

function closedDates(month: string): string[] {
  return readControls().noClosedDates ? [] : (closedDatesByMonth[month] ?? []);
}

function availability(month: string | null) {
  if (month === null || !MONTH.test(month)) return json(null, 400, "VALIDATION_ERROR", "เดือนต้องเป็นรูปแบบ YYYY-MM");
  const ahead = monthIndex(month) - monthIndex(today());
  if (ahead < 0) return json(null, 400, "VALIDATION_ERROR", "เดือนนี้ผ่านไปแล้ว");
  if (ahead > publicVenueFixture.bookingHorizonMonths) {
    return json({ reason: "beyond_horizon" }, 409, "RESERVATION_NOT_OPEN", "ยังไม่เปิดรับจองช่วงนั้น");
  }
  return json({ month, closedDates: closedDates(month) });
}

function refused(refusal: PublicRefusal) {
  if (refusal === "BOT_CHECK_FAILED") return json(null, 403, refusal, "ยืนยันว่าไม่ใช่บอทไม่สำเร็จ ลองใหม่อีกครั้ง");
  if (refusal === "INTERNAL_ERROR") return json(null, 500, refusal, "Internal server error");
  if (refusal === "RESERVATION_NOT_OPEN") return json({ reason: "beyond_horizon" }, 409, refusal, "ยังไม่เปิดรับจองช่วงนั้น");
  if (refusal === "RESERVATION_CONFLICT") return json(null, 409, refusal, "ช่วงเวลานี้มีการเหมาร้านแล้ว");
  if (refusal === "VALIDATION_ERROR") return json(null, 400, refusal, "เวลาจองต้องเป็นเวลาในอนาคต");
  return HttpResponse.json(
    { status: 429, code: refusal, message: "ส่งคำขอบ่อยเกินไป", data: null },
    { status: 429, headers: { "Retry-After": "60" } },
  );
}

function created(input: ReservationRequestWrite) {
  const receipt: ReservationRequestReceipt = {
    id: crypto.randomUUID(),
    status: "requested",
    scope: input.scope,
    startsAt: new Date(input.startsAt).toISOString(),
  };
  return json(receipt, 201);
}

async function request(body: unknown) {
  await delay(POST_DELAY_MS);
  const parsed = ReservationRequestWriteSchema.safeParse(body);
  // The API answers with the first schema message.
  if (!parsed.success) return json(null, 400, "VALIDATION_ERROR", parsed.error.issues.slice(0, 1).map((issue) => issue.message));
  if (Date.parse(parsed.data.startsAt) <= Date.now()) return json(null, 400, "VALIDATION_ERROR", "เวลาจองต้องเป็นเวลาในอนาคต");
  const refusal = takeRefusal();
  if (refusal) return refused(refusal);
  const date = bangkokDate(parsed.data.startsAt);
  if (parsed.data.scope === "seats" && closedDates(date.slice(0, 7)).includes(date)) return refused("RESERVATION_CONFLICT");
  return created(parsed.data);
}

// ---------- tickets ----------

/** The guest's link token and tickets of the one mock purchase. */
export const MOCK_E_TICKET_TOKEN = "A".repeat(43);
const HOLD_MINUTES = 15;
const MOCK_QR = "00020101021229370016A000000677010111011300812345678530376454031205802TH6304ABCD";
const holdsByKey = new Map<string, TicketHold>();

const vinylNight = publicEventsFixture.find((event) => event.id === publicEventId(2));
if (!vinylNight) throw new Error("the ticketed fixture event is missing");

export const publicETicketFixture: PublicETicket = {
  event: {
    id: vinylNight.id,
    title: vinylNight.title,
    startsAt: vinylNight.startsAt,
    endsAt: vinylNight.endsAt,
    posterUrl: vinylNight.posterUrl,
  },
  buyerName: "คุณบี",
  tickets: [
    { shortCode: "K7Q2MD", checkedInAt: "2026-12-12T13:14:00.000Z" },
    { shortCode: "K7Q2ME", checkedInAt: null },
  ],
};

function ticketRefused({ code, data, retryAfter }: TicketRefusal) {
  const [status, message] = TICKET_REFUSALS[code];
  const headers: Record<string, string> = retryAfter === undefined ? {} : { "Retry-After": String(retryAfter) };
  return HttpResponse.json({ status, code, message, data: data ?? null }, { status, headers });
}

function newHold(eventId: string, qty: number, unitPrice: string): TicketHold {
  return {
    id: crypto.randomUUID(),
    eventId,
    qty,
    unitPrice,
    amount: (Number(unitPrice) * qty).toFixed(2),
    qrPayload: MOCK_QR,
    expiresAt: new Date(Date.now() + HOLD_MINUTES * 60_000).toISOString(),
    status: "held",
  };
}

/** A replayed Idempotency-Key answers the first hold, before any refusal (the API's order). */
async function hold(eventId: string, key: string | null, body: unknown) {
  await delay(POST_DELAY_MS);
  const parsed = CreateTicketHoldSchema.safeParse(body);
  if (!parsed.success) return json(null, 400, "VALIDATION_ERROR", parsed.error.issues.slice(0, 1).map((issue) => issue.message));
  const replay = key === null ? undefined : holdsByKey.get(key);
  if (replay) return json(replay, 201);
  const refusal = readControls().holdRefusal;
  if (refusal) return ticketRefused(refusal);
  const sale = publicEventsFixture.find((event) => event.id === eventId)?.sale;
  if (!sale) return json(null, 404, "NOT_FOUND", "ไม่พบอีเวนต์ที่เปิดขายตั๋ว");
  const created = newHold(eventId, parsed.data.qty, sale.price);
  if (key !== null) holdsByKey.set(key, created);
  return json(created, 201);
}

async function slip(holdId: string, body: unknown) {
  const controls = readControls();
  await delay(controls.slipDelayMs ?? POST_DELAY_MS);
  if (!TicketSlipSchema.safeParse(body).success) return json(null, 400, "VALIDATION_ERROR", "ต้องส่งรูปสลิป");
  if (controls.slipRefusal) return ticketRefused(controls.slipRefusal);
  const purchase: TicketPurchase = {
    holdId,
    eTicketToken: MOCK_E_TICKET_TOKEN,
    tickets: publicETicketFixture.tickets.map((ticket) => ({ ...ticket, checkedInAt: null })),
  };
  return json(purchase);
}

async function events() {
  const controls = readControls();
  if (controls.eventsDelayMs !== undefined) await delay(controls.eventsDelayMs);
  if (controls.eventsDown || controls.eventsFail) return json(null, 503, "SERVICE_UNAVAILABLE", "ระบบไม่พร้อมให้บริการชั่วคราว");
  return json(controls.noEvents ? [] : publicEventsFixture);
}

export const publicSiteHandlers = [
  http.get("*/api/public/venue", () => {
    const controls = readControls();
    if (controls.venueDown) return json(null, 503, "SERVICE_UNAVAILABLE", "ระบบไม่พร้อมให้บริการชั่วคราว");
    return json(venue(controls));
  }),
  http.get("*/api/public/events", async () => await events()),
  http.post("*/api/public/events/:id/holds", async ({ request: req, params }) =>
    await hold(String(params.id), req.headers.get("idempotency-key"), await req.json()),
  ),
  http.post("*/api/public/holds/:id/slip", async ({ request: req, params }) => await slip(String(params.id), await req.json())),
  http.get("*/api/public/tickets/:token", ({ params }) =>
    params.token === MOCK_E_TICKET_TOKEN ? json(publicETicketFixture) : json(null, 404, "NOT_FOUND", "ไม่พบตั๋ว"),
  ),
  http.get("*/api/public/whole-bar-availability", ({ request: req }) => availability(new URL(req.url).searchParams.get("month"))),
  http.post("*/api/public/reservation-requests", async ({ request: req }) => await request(await req.json())),
];
