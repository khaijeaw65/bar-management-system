import {
  TicketCheckInSchema,
  TicketSearchQuerySchema,
  type TicketCheckInResult,
  type TicketReport,
  type TicketSearchRow,
  type TicketUsedData,
  type TicketWrongEventData,
} from "@bar/contracts";
import { delay, http, HttpResponse } from "msw";
import { z } from "zod";
import { publicEventId } from "./public-site";

// BRIEF-147 P-10: the door and report routes as ticket-door.controller.ts serves them. The store lives for one page
// load; controls in sessionStorage "mock-ticket-door" are read on every request.
const ControlsSchema = z.object({
  checkInDelayMs: z.number().int().optional(),
  summaryFail: z.literal(true).optional(),
  reportBefore: z.literal(true).optional(),
  reportEmpty: z.literal(true).optional(),
  reportDelayMs: z.number().int().optional(),
  reportStatus: z.union([z.literal(404), z.literal(500)]).optional(),
});
export type TicketDoorControls = z.infer<typeof ControlsSchema>;

const STORAGE_KEY = "mock-ticket-door";
const DOOR_EVENT = publicEventId(2);
const REPORT_EVENT = "e1000000-0000-4000-8000-000000000002";
const CHECKED_IN_AT = "2026-12-12T13:14:00.000Z";
const CHECKED_IN_BY = "แนน";
// The door's counter before this page load checks anyone in (board door·1).
const SOLD = 80;
const ALREADY_IN = 72;
const OTHER_EVENT_CODE = "P4X9TA";
const OTHER_EVENT: TicketWrongEventData = { eventTitle: "Vinyl Night vol.2", startsAt: "2026-11-14T13:00:00.000Z" };

interface DoorTicket {
  code: string;
  buyerName: string;
  phoneLast4: string;
  position: number;
  holdQty: number;
  used: TicketUsedData | null;
}

const seedTickets = (): DoorTicket[] => [
  { code: "K7Q2MD", buyerName: "คุณบี", phoneLast4: "4421", position: 1, holdQty: 2, used: null },
  { code: "K7Q2ME", buyerName: "คุณบี", phoneLast4: "4421", position: 2, holdQty: 2, used: null },
  { code: "M2R8TC", buyerName: "คุณบีม", phoneLast4: "0917", position: 1, holdQty: 1, used: null },
];

let tickets = seedTickets();

export const ticketReportFixture: TicketReport = {
  eventId: REPORT_EVENT,
  capacity: 80,
  sold: 80,
  checkedIn: 73,
  notArrived: 7,
  revenue: "22500.00",
  revenueByPrice: [
    { unitPrice: "250.00", qty: 30 },
    { unitPrice: "300.00", qty: 50 },
  ],
  // paidAt desc, as the API orders them. A sample: the list is not the whole 80 seats.
  buyers: [
    { buyerName: "คุณบี", phoneLast4: "4421", qty: 2, paidAt: "2026-12-10T14:03:00.000Z", earlyBird: false, checkedIn: 1 },
    { buyerName: "คุณบีม", phoneLast4: "0917", qty: 4, paidAt: "2026-12-09T05:40:00.000Z", earlyBird: false, checkedIn: 4 },
    { buyerName: "คุณต่อ", phoneLast4: "7702", qty: 1, paidAt: "2026-12-07T13:12:00.000Z", earlyBird: false, checkedIn: 0 },
    { buyerName: "คุณจอย", phoneLast4: "3380", qty: 6, paidAt: "2026-12-05T02:15:00.000Z", earlyBird: true, checkedIn: 6 },
    { buyerName: "คุณนุ่น", phoneLast4: null, qty: 2, paidAt: "2026-12-03T11:00:00.000Z", earlyBird: true, checkedIn: 2 },
  ],
  holds: { total: 41, paid: 30, paidSeats: 80, paidLate: 2, expiredUnpaid: 10, rejectedLate: 1 },
};

export function resetTicketDoor(): void {
  tickets = seedTickets();
  if (typeof sessionStorage !== "undefined") sessionStorage.removeItem(STORAGE_KEY);
}

function readControls(): TicketDoorControls {
  const stored = typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(STORAGE_KEY);
  return stored === null ? {} : ControlsSchema.parse(JSON.parse(stored));
}

// Own helper: importing handlers.ts's json() would make an import cycle (inventory.ts note).
function json(data: unknown, status = 200, code = "", message = "success") {
  return HttpResponse.json({ status, code, message, data }, { status });
}

const notFound = () => json(null, 404, "NOT_FOUND", "ไม่พบอีเวนต์");
const invalid = () => json(null, 400, "VALIDATION_ERROR", "ข้อมูลไม่ถูกต้อง");
const unusedCodes = (of: DoorTicket) =>
  tickets.filter((ticket) => ticket.buyerName === of.buyerName && ticket.used === null).map((ticket) => ticket.code);

function checkIn(body: unknown) {
  const parsed = TicketCheckInSchema.safeParse(body);
  if (!parsed.success) return invalid();
  const { eventId, code } = parsed.data;
  if (code === OTHER_EVENT_CODE) return json(OTHER_EVENT, 409, "TICKET_WRONG_EVENT", "ตั๋วของงานอื่น");
  const ticket = eventId === DOOR_EVENT ? tickets.find((entry) => entry.code === code) : undefined;
  if (!ticket) return json(null, 404, "TICKET_NOT_FOUND", "ไม่พบรหัสนี้");
  if (ticket.used) return json(ticket.used, 409, "TICKET_USED", "ตั๋วนี้เข้างานไปแล้ว");
  ticket.used = { checkedInAt: CHECKED_IN_AT, checkedInByName: CHECKED_IN_BY };
  const result: TicketCheckInResult = {
    shortCode: ticket.code,
    buyerName: ticket.buyerName,
    position: ticket.position,
    holdQty: ticket.holdQty,
    checkedInAt: CHECKED_IN_AT,
    otherUnused: unusedCodes(ticket),
  };
  return json(result);
}

function search(params: URLSearchParams) {
  const parsed = TicketSearchQuerySchema.safeParse(Object.fromEntries(params));
  if (!parsed.success) return invalid();
  const { eventId, q } = parsed.data;
  if (eventId !== DOOR_EVENT) return json([]);
  const byPhone = /^\d{4,}$/.test(q);
  const rows: TicketSearchRow[] = tickets
    .filter((ticket) => ticket.buyerName.toLowerCase().includes(q.toLowerCase()) || (byPhone && q.endsWith(ticket.phoneLast4)))
    .map((ticket) => ({
      shortCode: ticket.code,
      buyerName: ticket.buyerName,
      phoneLast4: ticket.phoneLast4,
      checkedInAt: ticket.used?.checkedInAt ?? null,
    }));
  return json(rows);
}

function summary() {
  if (readControls().summaryFail) return json(null, 500, "INTERNAL_ERROR", "Internal server error");
  return json({ sold: SOLD, checkedIn: ALREADY_IN + tickets.filter((ticket) => ticket.used !== null).length });
}

function reportOf({ reportBefore, reportEmpty }: TicketDoorControls): TicketReport {
  if (reportEmpty) {
    return {
      ...ticketReportFixture,
      sold: 0,
      checkedIn: 0,
      notArrived: 0,
      revenue: "0.00",
      revenueByPrice: [],
      buyers: [],
      holds: { total: 0, paid: 0, paidSeats: 0, paidLate: 0, expiredUnpaid: 0, rejectedLate: 0 },
    };
  }
  if (!reportBefore) return ticketReportFixture;
  return {
    ...ticketReportFixture,
    checkedIn: 0,
    notArrived: ticketReportFixture.sold,
    buyers: ticketReportFixture.buyers.map((buyer) => ({ ...buyer, checkedIn: 0 })),
  };
}

async function report(eventId: string) {
  const controls = readControls();
  if (controls.reportDelayMs) await delay(controls.reportDelayMs);
  if (controls.reportStatus === 500) return json(null, 500, "INTERNAL_ERROR", "Internal server error");
  if (controls.reportStatus === 404 || eventId !== REPORT_EVENT) return notFound();
  return json(reportOf(controls));
}

export const ticketDoorHandlers = [
  http.post("*/api/tickets/check-in", async ({ request }) => {
    const { checkInDelayMs } = readControls();
    if (checkInDelayMs) await delay(checkInDelayMs);
    return checkIn(await request.json());
  }),
  http.get("*/api/tickets/search", ({ request }) => search(new URL(request.url).searchParams)),
  http.get("*/api/tickets/door-summary", () => summary()),
  http.get("*/api/events/:id/tickets/report", async ({ params }) => await report(String(params.id))),
];
