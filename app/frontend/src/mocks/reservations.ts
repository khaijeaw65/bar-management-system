import {
  ConfirmSeatRequestSchema,
  ConfirmWholeBarSchema,
  ForfeitReservationPaymentSchema,
  RecordReservationPaymentSchema,
  RefundReservationPaymentSchema,
  ReservationArriveSchema,
  ReservationExtendSchema,
  ReservationPaymentKindSchema,
  ReservationSeatsWriteSchema,
  VerifySlipSchema,
  type ConfirmSeatRequest,
  type ConfirmWholeBar,
  type PaymentConfirmedVia,
  type PaymentMethod,
  type PermissionCode,
  type Reservation,
  type ReservationDepositStatus,
  type ReservationPaymentKind,
  type ReservationPaymentView,
  type ReservationSeatsWrite,
  type TableSummary,
} from "@bar/contracts";
import { delay, http, HttpResponse } from "msw";
import { logWrite, mockWrites } from "./inventory";
import { mockRoleCan } from "./permissions";

// BRIEF-116 §6: bookings as the E② API serves them (reservations.controller.ts, reservation-errors.ts — P-11).
// Off until a spec sets a control: then every list, write and the bookings seat layout answer from here.
// Controls live in sessionStorage, read on every request, so a spec can set them before the page loads.
export type ReservationsControl =
  | { kind: "listMode"; mode: "delay" | "error" | "empty" | null }
  | { kind: "layout"; layout: "bookings" | null }
  | { kind: "arriveSeatInUse" }
  | { kind: "refuseExtend" }
  | { kind: "arriveElsewhere"; id: string }
  | { kind: "extraSoonAt2025" }
  // BRIEF-129 §6
  | { kind: "w5" }
  | { kind: "requestTakenElsewhere"; id: string }
  | { kind: "ticketedOn2612" }
  | { kind: "overlapLate" }
  | { kind: "refuseConfirmRelease" }
  // BRIEF-136 §6
  | { kind: "w6" }
  | { kind: "qrRefusal"; code: "PROMPTPAY_NOT_SET" | "PAYMENT_MODE_UNAVAILABLE" }
  | { kind: "slipRefusal"; code: SlipRefusalCode }
  | { kind: "paidElsewhere" };

export type SlipRefusalCode = "SLIP_ALREADY_USED" | "SLIP_AMOUNT_SHORT" | "SLIP_SERVICE_UNAVAILABLE";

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
  deposit?: { amount: string; status: ReservationDepositStatus };
  fee?: { amount: string; status: ReservationDepositStatus };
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

// BRIEF-129 §6 control w5: two table bookings on the night of คุณเอช's whole-bar request, and two more requests.
const W5_P: SeedRow = {
  n: 13,
  guest: "คุณพี",
  head: 4,
  status: "booked",
  start: "2026-12-26T19:30",
  release: "2026-12-26T21:00",
  seats: ["T4"],
  deposit: { amount: "400.00", status: "paid" },
};
const W5: SeedRow[] = [
  W5_P,
  { n: 14, guest: "คุณคิว", head: 2, status: "booked", start: "2026-12-26T21:00", release: "2026-12-26T22:30", seats: ["C1", "C2"] },
  { n: 15, guest: "คุณยู", head: 4, status: "requested", start: "2026-12-19T20:00", source: "guest", phone: "081-444-5555", note: "ขอนั่งใกล้เวที" },
  {
    n: 16,
    guest: "คุณวี",
    head: 40,
    status: "requested",
    start: "2026-12-19T18:00",
    end: "2026-12-19T23:00",
    source: "guest",
    wholeBar: true,
    phone: "081-666-7777",
    note: "งานวันเกิด",
  },
];

// BRIEF-136 §6 control w6: a booked whole bar with deposit and fee pending, and two cancelled bookings with paid money.
const W6: SeedRow[] = [
  {
    n: 17,
    guest: "คุณพลอย",
    head: 40,
    status: "booked",
    start: "2026-12-27T18:00",
    end: "2026-12-27T23:00",
    source: "guest",
    wholeBar: true,
    phone: "081-777-8888",
    note: "งานแต่ง",
    deposit: { amount: "3000.00", status: "pending" },
    fee: { amount: "5000.00", status: "pending" },
  },
  {
    n: 18,
    guest: "คุณคิม",
    head: 4,
    status: "cancelled",
    start: "2026-12-10T22:30",
    release: "2026-12-10T23:59",
    seats: ["T4"],
    deposit: { amount: "400.00", status: "paid" },
  },
  {
    n: 19,
    guest: "คุณนก",
    head: 30,
    status: "cancelled",
    start: "2026-12-28T18:00",
    end: "2026-12-28T23:00",
    source: "guest",
    wholeBar: true,
    deposit: { amount: "2000.00", status: "paid" },
    fee: { amount: "5000.00", status: "paid" },
  },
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
    feeStatus: row.fee?.status ?? null,
    feeAmount: row.fee?.amount ?? null,
    createdAt: STAMP,
    updatedAt: STAMP,
  };
}

export function reservationSeed(extra = false, w5 = false, w6 = false): Reservation[] {
  return [...SEED, ...(extra ? EXTRA : []), ...(w5 ? W5 : []), ...(w6 ? W6 : [])].map(fromSeed);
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

const rowState = () => (rows ??= reservationSeed(has("extraSoonAt2025"), has("w5"), has("w6")));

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
    if (value.kind === "requestTakenElsewhere") {
      takeElsewhere(find(value.id));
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

// BRIEF-129 P-9: confirm / decline, copied from reservations.controller.ts, whole-bar-reservations.controller.ts and
// reservation-errors.ts. Windows as reservation.sql.ts BOOKING_WINDOW: seats [start, release ?? start], whole bar [start, end].
type Window = [number, number];

const TAKEN_LENGTH_MS = 90 * 60_000;
const MAX_RELEASE_MS = 12 * HOUR_MS;
const RELEASE_TOO_LATE = "ขยายเวลาปล่อยโต๊ะได้ไม่เกิน 12 ชั่วโมงหลังเวลาจอง";

function windowOf(row: Reservation): Window {
  const start = Date.parse(row.startsAt);
  const end = row.scope === "whole_bar" ? row.endsAt : row.releaseAt;
  return [start, end === null ? start : Date.parse(end)];
}

const meets = (a: Window, b: Window) => a[0] <= b[1] && b[0] <= a[1];
const blocks = (row: Reservation) => row.status === "booked" || row.status === "arrived";
const nightOf = (row: Reservation) => new Date(Date.parse(row.startsAt) + 7 * HOUR_MS).toISOString().slice(0, 10);

/** requestTakenElsewhere: another device confirmed it on T6, release 90 minutes after the start, no deposit. */
function takeElsewhere(row: Reservation): void {
  const releaseAt = new Date(Date.parse(row.startsAt) + TAKEN_LENGTH_MS).toISOString();
  store({ ...row, status: "booked", seats: [seatRef("T6")], releaseAt, depositStatus: null, depositAmount: null });
}

/** A one-shot control: returned once, then it is cleared. */
function takeEntry(kind: ReservationsControl["kind"]): ReservationsControl | null {
  const controls = readControls() ?? [];
  const found = controls.find((entry) => entry.kind === kind);
  if (!found) return null;
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(controls.filter((entry) => entry.kind !== kind)));
  return found;
}

const takeControl = (kind: ReservationsControl["kind"]): boolean => takeEntry(kind) !== null;

function payment(amount: string) {
  return Number(amount) > 0 ? { amount, status: "pending" as const } : { amount: null, status: null };
}

function confirmRefusal(row: Reservation, body: ConfirmSeatRequest) {
  if (row.scope === "whole_bar") return wholeBarRoute();
  if (row.status !== "requested") return notOpen();
  if (takeControl("refuseConfirmRelease")) return invalid(RELEASE_TOO_LATE);
  const start = Date.parse(row.startsAt);
  const release = body.releaseAt === null ? start : Date.parse(body.releaseAt);
  if (body.releaseAt !== null && release <= start) return invalid("เวลาปล่อยโต๊ะต้องหลังเวลาจอง");
  if (release - start > MAX_RELEASE_MS) return invalid(RELEASE_TOO_LATE);
  const known = new Set(seatState().map((entry) => entry.id));
  if (body.tableSeatIds.some((id) => !known.has(id))) return invalid("ไม่พบโต๊ะ หรือโต๊ะนี้ปิดใช้แล้ว");
  const takenNight = rowState().some((other) => other.scope === "whole_bar" && blocks(other) && meets(windowOf(other), [start, release]));
  return takenNight ? json(null, 409, "RESERVATION_CONFLICT", "ช่วงเวลานี้มีการเหมาร้านแล้ว") : null;
}

function confirmSeats(row: Reservation, body: ConfirmSeatRequest) {
  const refused = confirmRefusal(row, body);
  if (refused) return refused;
  const deposit = payment(body.depositAmount);
  return json(
    store({
      ...row,
      status: "booked",
      releaseAt: body.releaseAt === null ? null : new Date(body.releaseAt).toISOString(),
      seats: seatState().filter((entry) => body.tableSeatIds.includes(entry.id)).map(({ id, label }) => ({ id, label })),
      depositAmount: deposit.amount,
      depositStatus: deposit.status,
    }),
  );
}

/** NIGHT_RULE: bookings in the way (a whole bar lists no seats), or none for the ticketed event of 26 ธ.ค. */
function nightRefusal(row: Reservation) {
  const lateBooking = reservationId(W5_P.n);
  if (nightOf(row) === "2026-12-26" && has("overlapLate") && !byId(lateBooking)) store(fromSeed(W5_P));
  const overlapping = rowState()
    .filter((other) => other.id !== row.id && blocks(other) && meets(windowOf(other), windowOf(row)))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .map((other) => ({ id: other.id, guestName: other.guestName, startsAt: other.startsAt, seats: other.seats.map((seat) => seat.label) }));
  const ticketed = nightOf(row) === "2026-12-26" && has("ticketedOn2612");
  if (overlapping.length === 0 && !ticketed) return null;
  return json({ overlapping }, 409, "RESERVATION_CONFLICT", "ช่วงเวลานี้มีการจองหรืออีเวนต์อยู่แล้ว");
}

function confirmWholeBar(row: Reservation, body: ConfirmWholeBar) {
  if (row.scope !== "whole_bar") return notFound();
  if (row.status !== "requested") return notOpen();
  const refused = nightRefusal(row);
  if (refused) return refused;
  const deposit = payment(body.depositAmount);
  const fee = payment(body.feeAmount);
  return json(
    store({ ...row, status: "booked", depositAmount: deposit.amount, depositStatus: deposit.status, feeAmount: fee.amount, feeStatus: fee.status }),
  );
}

async function readJson(request: Request): Promise<unknown> {
  const body: unknown = await request.json();
  logWrite(request, body);
  return body;
}

function byId(id: unknown): Reservation | undefined {
  return rowState().find((entry) => entry.id === String(id));
}

// BRIEF-136 P-10: E⑥ deposit / fee rules, copied from reservation-payments.controller.ts, reservation-payment-fields.ts,
// reservation-slip-errors.ts and payment-draft.ts. The guard answers first (403), then the body (400), then the row.
type PayAction = "qr" | "slip" | "record" | "refund" | "forfeit";
type Reply = ReturnType<typeof json>;
type Gate = { refused: Reply } | { row: Reservation; kind: ReservationPaymentKind; amount: string };

const QR_PAYLOAD = "00020101021229370016A000000677010111";
const SLIP_DELAY_MS = 800;
const QR_REFUSALS = { PROMPTPAY_NOT_SET: "ยังไม่ได้ตั้งพร้อมเพย์", PAYMENT_MODE_UNAVAILABLE: "โหมดการชำระเงินนี้ยังไม่พร้อม" } as const;
const SLIP_REFUSALS: Record<SlipRefusalCode, { status: number; message: string }> = {
  SLIP_ALREADY_USED: { status: 409, message: "สลิปนี้ใช้แล้ว" },
  SLIP_AMOUNT_SHORT: { status: 422, message: "ยอดในสลิปน้อยกว่าบิล" },
  SLIP_SERVICE_UNAVAILABLE: { status: 503, message: "ตรวจสลิปไม่ได้ชั่วคราว" },
};

const forbidden = (code: PermissionCode) => json({ missing: [code] }, 403, "FORBIDDEN", "ไม่มีสิทธิ์ใช้งานส่วนนี้");
const invalidState = () => json(null, 409, "INVALID_STATE_TRANSITION", "สถานะรายการชำระเงินไม่ถูกต้อง");
const noPayment = () => json(null, 404, "NOT_FOUND", "ไม่พบรายการชำระเงินของการจองนี้");
const resolving = (action: PayAction) => action === "refund" || action === "forfeit";

/** The fee and every refund / forfeit need event:manage; collecting a deposit needs reservation:write. */
const permissionFor = (kind: ReservationPaymentKind, action: PayAction): PermissionCode =>
  kind === "fee" || resolving(action) ? "event:manage" : "reservation:write";

function moneyOf(row: Reservation, kind: ReservationPaymentKind) {
  const amount = kind === "deposit" ? row.depositAmount : row.feeAmount;
  const status = kind === "deposit" ? row.depositStatus : row.feeStatus;
  return amount === null || status === null ? null : { amount, status };
}

const withStatus = (row: Reservation, kind: ReservationPaymentKind, status: ReservationDepositStatus): Reservation =>
  kind === "deposit" ? { ...row, depositStatus: status } : { ...row, feeStatus: status };

/** The guard: an unknown kind is a route that does not exist. */
function denied(kindParam: unknown, action: PayAction): { refused: Reply } | { kind: ReservationPaymentKind } {
  const kind = ReservationPaymentKindSchema.safeParse(kindParam);
  if (!kind.success) return { refused: notFound() };
  const code = permissionFor(kind.data, action);
  return mockRoleCan(code) ? { kind: kind.data } : { refused: forbidden(code) };
}

/** PAY_ERRORS / RESOLVE_ERRORS: the booking's state, then its payment row, then that row's status. */
function rowGate(id: unknown, kind: ReservationPaymentKind, action: PayAction): Gate {
  const row = byId(id);
  if (!row) return { refused: notFound() };
  const open = row.status === "booked" || row.status === "arrived";
  if (resolving(action) ? row.status !== "cancelled" : !open) return { refused: notOpen() };
  const money = moneyOf(row, kind);
  if (!money) return { refused: noPayment() };
  if (money.status !== (resolving(action) ? "paid" : "pending")) return { refused: invalidState() };
  // paidElsewhere: another device settled this money first (never on the QR).
  if (action !== "qr" && takeControl("paidElsewhere")) {
    store(withStatus(row, kind, "paid"));
    return { refused: invalidState() };
  }
  return { row, kind, amount: money.amount };
}

interface Settled {
  method: PaymentMethod;
  confirmedVia: PaymentConfirmedVia | null;
  paidAt: string | null;
  resolvedNote: string | null;
}

function settle(gate: Extract<Gate, { row: Reservation }>, status: ReservationDepositStatus, settled: Settled) {
  store(withStatus(gate.row, gate.kind, status));
  // A payment id per booking and kind: the booking's id with its first digit swapped (d = deposit, f = fee).
  const id = `${gate.kind === "deposit" ? "d" : "f"}${gate.row.id.slice(1)}`;
  const view: ReservationPaymentView = { id, kind: gate.kind, amount: gate.amount, status, ...settled };
  return json(view);
}

/** Seeded paid money came in by slip before the clock's day. */
const PAID_BY_SLIP = { method: "promptpay", confirmedVia: "slip_verify", paidAt: STAMP } as const;

function payQr(request: Request, params: Record<string, unknown>) {
  logWrite(request, null);
  const guard = denied(params.kind, "qr");
  if ("refused" in guard) return guard.refused;
  const gate = rowGate(params.id, guard.kind, "qr");
  if ("refused" in gate) return gate.refused;
  const refusal = readControls()?.findLast((entry) => entry.kind === "qrRefusal");
  if (refusal?.kind === "qrRefusal") return json(null, 409, refusal.code, QR_REFUSALS[refusal.code]);
  return json({ qrPayload: QR_PAYLOAD, amount: gate.amount, kind: gate.kind });
}

async function paySlip(request: Request, params: Record<string, unknown>) {
  const body = await readJson(request);
  await delay(SLIP_DELAY_MS);
  const guard = denied(params.kind, "slip");
  if ("refused" in guard) return guard.refused;
  const parsed = VerifySlipSchema.safeParse(body);
  if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
  const gate = rowGate(params.id, guard.kind, "slip");
  if ("refused" in gate) return gate.refused;
  const refusal = takeEntry("slipRefusal");
  if (refusal?.kind === "slipRefusal") return json(null, SLIP_REFUSALS[refusal.code].status, refusal.code, SLIP_REFUSALS[refusal.code].message);
  return settle(gate, "paid", { method: "promptpay", confirmedVia: "slip_verify", paidAt: new Date().toISOString(), resolvedNote: null });
}

async function payRecord(request: Request, params: Record<string, unknown>) {
  const body = await readJson(request);
  const guard = denied(params.kind, "record");
  if ("refused" in guard) return guard.refused;
  const parsed = RecordReservationPaymentSchema.safeParse(body);
  if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
  const gate = rowGate(params.id, guard.kind, "record");
  if ("refused" in gate) return gate.refused;
  const { method } = parsed.data;
  return settle(gate, "paid", { method, confirmedVia: method === "cash" ? "cash" : "manual", paidAt: new Date().toISOString(), resolvedNote: null });
}

async function payResolve(request: Request, params: Record<string, unknown>, action: "refund" | "forfeit") {
  const body = await readJson(request);
  const guard = denied(params.kind, action);
  if ("refused" in guard) return guard.refused;
  const parsed = action === "refund" ? RefundReservationPaymentSchema.safeParse(body) : ForfeitReservationPaymentSchema.safeParse(body);
  if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
  const gate = rowGate(params.id, guard.kind, action);
  if ("refused" in gate) return gate.refused;
  return settle(gate, action === "refund" ? "refunded" : "forfeited", { ...PAID_BY_SLIP, resolvedNote: parsed.data.note ?? null });
}

/** P-11 / whole-bar-reservations.controller.ts cancel: event:manage; a seat booking is not found; payments untouched. */
async function cancelWholeBar(request: Request, id: unknown) {
  await readJson(request);
  if (!mockRoleCan("event:manage")) return forbidden("event:manage");
  const row = byId(id);
  if (!row || row.scope !== "whole_bar") return notFound();
  if (row.status !== "booked") return notOpen();
  return json(store({ ...row, status: "cancelled" }));
}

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
  http.post("*/api/reservations/:id/confirm", async ({ request, params }) => {
    const parsed = ConfirmSeatRequestSchema.safeParse(await readJson(request));
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const row = byId(params.id);
    return row ? confirmSeats(row, parsed.data) : notFound();
  }),
  http.post("*/api/reservations/:id/decline", async ({ request, params }) => {
    await readJson(request);
    const row = byId(params.id);
    if (!row) return notFound();
    return row.status === "requested" ? json(store({ ...row, status: "declined" })) : notOpen();
  }),
  http.post("*/api/reservations/whole-bar/:id/confirm", async ({ request, params }) => {
    const parsed = ConfirmWholeBarSchema.safeParse(await readJson(request));
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const row = byId(params.id);
    return row ? confirmWholeBar(row, parsed.data) : notFound();
  }),
  http.post("*/api/reservations/whole-bar/:id/cancel", ({ request, params }) => cancelWholeBar(request, params.id)),
  http.post("*/api/reservations/:id/:kind/qr", ({ request, params }) => payQr(request, params)),
  http.post("*/api/reservations/:id/:kind/slip", ({ request, params }) => paySlip(request, params)),
  http.post("*/api/reservations/:id/:kind/record", ({ request, params }) => payRecord(request, params)),
  http.post("*/api/reservations/:id/:kind/refund", ({ request, params }) => payResolve(request, params, "refund")),
  http.post("*/api/reservations/:id/:kind/forfeit", ({ request, params }) => payResolve(request, params, "forfeit")),
  http.post("*/api/reservations/:id/arrive", async ({ request, params }) => {
    const parsed = ReservationArriveSchema.safeParse(await readJson(request));
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const row = byId(params.id);
    if (!row) return notFound();
    if (row.status !== "booked") return notOpen();
    return arrive(row, parsed.data.tableSeatId);
  }),
];
