import {
  ReservationArriveSchema,
  ReservationExtendSchema,
  ReservationSeatsWriteSchema,
  type Reservation,
  type ReservationSeatsWrite,
  type TableSummary,
} from "@bar/contracts";
import { delay, http, HttpResponse } from "msw";
import { logWrite, mockWrites } from "./inventory";

// BRIEF-116 §6: bookings as the E② API serves them (reservations.controller.ts, reservation-errors.ts — P-11).
// Off until a spec sets a control: then every list, write and the bookings seat layout answer from here.
// Controls live in sessionStorage, read on every request, so a spec can set them before the page loads.
export type ReservationsControl =
  | { kind: "listMode"; mode: "delay" | "error" | "empty" | null }
  | { kind: "layout"; layout: "bookings" | null }
  | { kind: "arriveSeatInUse" }
  | { kind: "refuseExtend" }
  | { kind: "arriveElsewhere"; id: string }
  | { kind: "extraSoonAt2025" };

const STORAGE_KEY = "pos-mock-reservations";
const LIST_DELAY_MS = 3000;
const HOUR_MS = 60 * 60 * 1000;
const STAMP = "2026-12-01T03:00:00.000Z";
const NOT_OPEN = "การจองนี้ไม่ได้อยู่ในสถานะจองแล้ว";

export const reservationId = (n: number) => `b0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const seatId = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const visitId = (n: number) => `20000000-0000-4000-8000-${String(100 + n).padStart(12, "0")}`;
const bangkok = (local: string) => new Date(`${local}:00+07:00`).toISOString();

const SEATS: Array<{ n: number; label: string; kind: TableSummary["kind"] }> = [
  ...[1, 2, 3, 4, 5, 6, 7].map((n) => ({ n, label: `T${n}`, kind: "table" as const })),
  ...[1, 2, 3, 4].map((n) => ({ n: 10 + n, label: `C${n}`, kind: "counter" as const })),
];
const seatRef = (label: string) => {
  const found = SEATS.find((entry) => entry.label === label);
  if (!found) throw new Error(`unknown mock seat ${label}`);
  return { id: seatId(found.n), label };
};

interface SeedRow {
  n: number;
  guest: string;
  head: number;
  status: Reservation["status"];
  start: string;
  release?: string;
  end?: string;
  seats?: string[];
  source?: Reservation["source"];
  wholeBar?: boolean;
  phone?: string;
  note?: string;
  deposit?: { amount: string; status: NonNullable<Reservation["depositStatus"]> };
}

const SEED: SeedRow[] = [
  { n: 1, guest: "คุณอี", head: 2, status: "arrived", start: "2026-12-10T18:30", seats: ["T1"] },
  { n: 2, guest: "คุณเอฟ", head: 4, status: "booked", start: "2026-12-10T19:00", release: "2026-12-10T19:45", seats: ["T7"] },
  {
    n: 3,
    guest: "คุณเอ",
    head: 4,
    status: "booked",
    start: "2026-12-10T19:30",
    release: "2026-12-10T21:00",
    seats: ["T5"],
    phone: "081-111-2222",
    note: "ขอโต๊ะริมหน้าต่าง",
  },
  {
    n: 4,
    guest: "คุณบี",
    head: 6,
    status: "booked",
    start: "2026-12-10T20:00",
    release: "2026-12-10T21:30",
    seats: ["T2", "T3"],
    source: "guest",
    phone: "089-555-4421",
    deposit: { amount: "600.00", status: "paid" },
  },
  {
    n: 5,
    guest: "คุณซี",
    head: 2,
    status: "booked",
    start: "2026-12-10T20:30",
    release: "2026-12-10T22:00",
    seats: ["C3", "C4"],
    deposit: { amount: "200.00", status: "pending" },
  },
  { n: 6, guest: "คุณจี", head: 2, status: "booked", start: "2026-12-10T21:00", release: "2026-12-10T22:30", seats: ["C1", "C2"] },
  { n: 7, guest: "คุณดี", head: 6, status: "requested", start: "2026-12-10T21:00", source: "guest", phone: "081-222-3333" },
  {
    n: 8,
    guest: "คุณเอช",
    head: 25,
    status: "requested",
    start: "2026-12-26T19:00",
    end: "2026-12-27T02:00",
    source: "guest",
    wholeBar: true,
    phone: "081-333-4444",
    note: "งานเลี้ยงบริษัท",
  },
  { n: 9, guest: "คุณไอ", head: 4, status: "cancelled", start: "2026-12-10T22:00", seats: ["T4"] },
  // The booked whole bar of ส. 19 ธ.ค. (the night P-11 answers RESERVATION_CONFLICT): only in เดือนนี้.
  { n: 10, guest: "คุณเจ", head: 30, status: "booked", start: "2026-12-19T19:00", end: "2026-12-20T02:00", wholeBar: true },
];

// extraSoonAt2025: two more rows starting 20:30, so three rows enter อีก 5 นาที in one tick.
const EXTRA: SeedRow[] = [
  { n: 11, guest: "คุณแอล", head: 2, status: "booked", start: "2026-12-10T20:30", release: "2026-12-10T22:00", seats: ["T4"] },
  { n: 12, guest: "คุณเอ็ม", head: 2, status: "booked", start: "2026-12-10T20:30", release: "2026-12-10T22:00", seats: ["T6"] },
];

function fromSeed(row: SeedRow): Reservation {
  return {
    id: reservationId(row.n),
    scope: row.wholeBar ? "whole_bar" : "seats",
    source: row.source ?? "staff",
    status: row.status,
    startsAt: bangkok(row.start),
    releaseAt: row.release ? bangkok(row.release) : null,
    endsAt: row.end ? bangkok(row.end) : null,
    guestName: row.guest,
    guestPhone: row.phone ?? null,
    headcount: row.head,
    note: row.note ?? null,
    seats: (row.seats ?? []).map(seatRef),
    visitId: row.status === "arrived" ? visitId(row.n) : null,
    depositStatus: row.deposit?.status ?? null,
    depositAmount: row.deposit?.amount ?? null,
    feeStatus: null,
    feeAmount: null,
    createdAt: STAMP,
    updatedAt: STAMP,
  };
}

export function reservationSeed(extra = false): Reservation[] {
  return [...SEED, ...(extra ? EXTRA : [])].map(fromSeed);
}

function readControls(): ReservationsControl[] | null {
  const stored = typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(STORAGE_KEY);
  return stored === null ? null : (JSON.parse(stored) as ReservationsControl[]);
}

function has(kind: ReservationsControl["kind"]): boolean {
  return readControls()?.some((entry) => entry.kind === kind) ?? false;
}

function listMode(): "delay" | "error" | "empty" | null {
  const found = readControls()?.findLast((entry) => entry.kind === "listMode");
  return found?.kind === "listMode" ? found.mode : null;
}

function bookingsLayout(): boolean {
  const found = readControls()?.findLast((entry) => entry.kind === "layout");
  return found?.kind === "layout" && found.layout === "bookings";
}

let rows: Reservation[] | null = null;
let nextVisit = 100;
let seats: TableSummary[] | null = null;
const createdByKey = new Map<string, Reservation>();

const rowState = () => (rows ??= reservationSeed(has("extraSoonAt2025")));

function seatState(): TableSummary[] {
  seats ??= SEATS.map(({ n, label, kind }) => ({
    id: seatId(n),
    label,
    kind,
    sortOrder: n,
    staffCall: null,
    currentVisit:
      label === "T1"
        ? { id: visitId(1), state: "active", openedAt: bangkok("2026-12-10T18:30"), guestLabel: "คุณอี", total: "640.00", itemCount: 3, staffCalled: false, paymentPending: false }
        : null,
  }));
  return seats;
}

export function resetReservations(): void {
  rows = null;
  seats = null;
  createdByKey.clear();
  nextVisit = 100;
  if (typeof sessionStorage !== "undefined") sessionStorage.removeItem(STORAGE_KEY);
}

export const reservationsMockControls = {
  control(value: ReservationsControl) {
    if (value.kind === "arriveElsewhere") {
      store({ ...find(value.id), status: "arrived", visitId: visitId(99) });
      return;
    }
    const kept = (readControls() ?? []).filter((entry) => entry.kind !== value.kind);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...kept, value]));
  },
  writes: () => mockWrites(),
};

function json(data: unknown, status = 200, code = "", message: string | string[] = "success") {
  return HttpResponse.json({ status, code, message, data }, { status });
}

const invalid = (message: string | string[]) => json(null, 400, "VALIDATION_ERROR", message);
const notOpen = () => json({ reason: "not_pending" }, 409, "RESERVATION_NOT_OPEN", NOT_OPEN);
const wholeBarRoute = () => json(null, 409, "INVALID_STATE_TRANSITION", "การเหมาร้านแก้ไขได้จากเมนูเหมาร้านเท่านั้น");

function find(id: string): Reservation {
  const found = rowState().find((entry) => entry.id === id);
  if (!found) throw new Error(`unknown mock reservation ${id}`);
  return found;
}

function store(next: Reservation): Reservation {
  const stamped = { ...next, updatedAt: new Date().toISOString() };
  rows = rowState().some((entry) => entry.id === next.id)
    ? rowState().map((entry) => (entry.id === next.id ? stamped : entry))
    : [...rowState(), stamped];
  return stamped;
}

const notFound = () => json(null, 404, "NOT_FOUND", "ไม่พบการจอง");

/** ROW_RULE: whole bar → owner routes; anything not booked → RESERVATION_NOT_OPEN. */
function rowRefusal(row: Reservation) {
  if (row.scope === "whole_bar") return wholeBarRoute();
  if (row.status !== "booked") return notOpen();
  return null;
}

/** SEATS_RULE: known seats; the booked whole bar of ส. 19 ธ.ค. blocks the night. */
function seatsRefusal(body: ReservationSeatsWrite) {
  const known = new Set(seatState().map((entry) => entry.id));
  if (body.tableSeatIds.some((id) => !known.has(id))) return invalid("ไม่พบโต๊ะ หรือโต๊ะนี้ปิดใช้แล้ว");
  const night = new Date(Date.parse(body.startsAt) + 7 * HOUR_MS).toISOString().slice(0, 10);
  if (night === "2026-12-19") return json(null, 409, "RESERVATION_CONFLICT", "ช่วงเวลานี้มีการเหมาร้านแล้ว");
  return null;
}

function written(body: ReservationSeatsWrite) {
  return {
    startsAt: new Date(body.startsAt).toISOString(),
    releaseAt: body.releaseAt === null ? null : new Date(body.releaseAt).toISOString(),
    guestName: body.guestName,
    guestPhone: body.guestPhone,
    headcount: body.headcount,
    note: body.note,
    seats: body.tableSeatIds.map((id) => ({ id, label: seatState().find((entry) => entry.id === id)?.label ?? id })),
  };
}

function create(body: ReservationSeatsWrite, key: string | null) {
  const replay = key ? createdByKey.get(key) : undefined;
  if (replay) return json(replay, 201);
  const refused = seatsRefusal(body);
  if (refused) return refused;
  const now = new Date().toISOString();
  const made = store({
    id: crypto.randomUUID(),
    scope: "seats",
    source: "staff",
    status: "booked",
    endsAt: null,
    visitId: null,
    depositStatus: null,
    depositAmount: null,
    feeStatus: null,
    feeAmount: null,
    createdAt: now,
    updatedAt: now,
    ...written(body),
  });
  if (key) createdByKey.set(key, made);
  return json(made, 201);
}

function arrive(row: Reservation, tableSeatId: string) {
  const allowed = row.scope === "whole_bar" ? seatState().map((entry) => entry.id) : row.seats.map((entry) => entry.id);
  const seat = seatState().find((entry) => entry.id === tableSeatId);
  if (!seat || !allowed.includes(tableSeatId)) return invalid("โต๊ะนี้ไม่ได้อยู่ในการจอง หรือปิดใช้แล้ว");
  if (seat.currentVisit || (has("arriveSeatInUse") && seat.label === "T2")) {
    return json(null, 409, "SEAT_IN_USE", "มีแขกอยู่ที่โต๊ะนี้");
  }
  nextVisit += 1;
  const opened = visitId(nextVisit);
  seats = seatState().map((entry) =>
    entry.id === tableSeatId
      ? { ...entry, currentVisit: { id: opened, state: "open", openedAt: new Date().toISOString(), guestLabel: row.guestName, total: "0.00", itemCount: 0, staffCalled: false, paymentPending: false } }
      : entry,
  );
  return json({ reservation: store({ ...row, status: "arrived", visitId: opened }), visitId: opened, headcount: row.headcount });
}

function extend(row: Reservation, minutes: number) {
  const from = Date.parse(row.releaseAt ?? row.startsAt);
  const next = from + minutes * 60_000;
  if (has("refuseExtend") || next - Date.parse(row.startsAt) > 12 * HOUR_MS) {
    return invalid("ขยายเวลาปล่อยโต๊ะได้ไม่เกิน 12 ชั่วโมงหลังเวลาจอง");
  }
  return json(store({ ...row, releaseAt: new Date(next).toISOString() }));
}

async function readJson(request: Request): Promise<unknown> {
  const body: unknown = await request.json();
  logWrite(request, body);
  return body;
}

const byId = (id: unknown) => rowState().find((entry) => entry.id === String(id));

export const reservationsHandlers = [
  // The bookings seat layout (§6): only when a spec turns it on; otherwise the floor mock in handlers.ts answers.
  http.get("*/api/tables", () => (bookingsLayout() ? json({ items: seatState() }) : undefined)),
  http.get("*/api/reservations", async ({ request }) => {
    if (readControls() === null) return json([]);
    const mode = listMode();
    if (mode === "delay") await delay(LIST_DELAY_MS);
    if (mode === "error") return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
    if (mode === "empty") return json([]);
    const url = new URL(request.url);
    const from = Date.parse(url.searchParams.get("from") ?? "");
    const to = Date.parse(url.searchParams.get("to") ?? "");
    return json(rowState().filter((entry) => Date.parse(entry.startsAt) >= from && Date.parse(entry.startsAt) < to));
  }),
  http.post("*/api/reservations", async ({ request }) => {
    const parsed = ReservationSeatsWriteSchema.safeParse(await readJson(request));
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    return create(parsed.data, request.headers.get("idempotency-key"));
  }),
  http.patch("*/api/reservations/:id", async ({ request, params }) => {
    const parsed = ReservationSeatsWriteSchema.safeParse(await readJson(request));
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const row = byId(params.id);
    if (!row) return notFound();
    const refused = rowRefusal(row) ?? seatsRefusal(parsed.data);
    if (refused) return refused;
    return json(store({ ...row, ...written(parsed.data) }));
  }),
  http.post("*/api/reservations/:id/extend", async ({ request, params }) => {
    const parsed = ReservationExtendSchema.safeParse(await readJson(request));
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const row = byId(params.id);
    if (!row) return notFound();
    return rowRefusal(row) ?? extend(row, parsed.data.minutes);
  }),
  http.post("*/api/reservations/:id/cancel", async ({ request, params }) => {
    await readJson(request);
    const row = byId(params.id);
    if (!row) return notFound();
    return rowRefusal(row) ?? json(store({ ...row, status: "cancelled" }));
  }),
  http.post("*/api/reservations/:id/arrive", async ({ request, params }) => {
    const parsed = ReservationArriveSchema.safeParse(await readJson(request));
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const row = byId(params.id);
    if (!row) return notFound();
    if (row.status !== "booked") return notOpen();
    return arrive(row, parsed.data.tableSeatId);
  }),
];
