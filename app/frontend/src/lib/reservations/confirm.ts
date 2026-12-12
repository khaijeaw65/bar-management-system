import {
  ConfirmSeatRequestSchema,
  ReservationConflictDataSchema,
  type ConfirmSeatRequest,
  type ConfirmWholeBar,
  type Reservation,
  type ReservationConflictData,
} from "@bar/contracts";
import { ApiError, isPermissionDenied } from "@/lib/api/errors";
import { dayTitle } from "@/lib/reservations/day";
import type { BookingValues } from "@/lib/reservations/form";
import { depositText, shortBaht } from "@/lib/reservations/rows";
import { businessToday, formatInstantClock, formatShortDateTime } from "@/lib/utils/business-date";

// BRIEF-129: the rules behind the confirm-request and whole-bar dialogs (P-3 – P-7).
const OFFSET_MS = 7 * 3600_000;
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const DEFAULT_RELEASE_MS = 90 * MINUTE_MS;
// The longest release after a start (reservation.sql.ts / releaseTooLate): a seat booking that began this long
// before the whole bar can still be holding its tables when it starts.
const LONGEST_RELEASE_MS = 12 * 3600_000;

const totalFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const wall = (iso: string) => new Date(Date.parse(iso) + OFFSET_MS).toISOString();
/** An instant's Bangkok calendar date, "2026-12-26". */
export const bangkokDate = (iso: string) => wall(iso).slice(0, 10);

// ── money (P-4) ──────────────────────────────────────────────────────────────

const MONEY_EMPTY = "ใส่จำนวนเงิน (0 ได้)";
const MONEY_INVALID = "จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง";

/** "5,000" → "5000.00"; empty or anything else → the inline message. */
export function moneyOf(text: string): { amount: string } | { error: string } {
  const plain = text.replaceAll(",", "").trim();
  if (plain === "") return { error: MONEY_EMPTY };
  if (!/^\d+(\.\d{0,2})?$/.test(plain)) return { error: MONEY_INVALID };
  return { amount: Number(plain).toFixed(2) };
}

// ── deposit default (P-3, DR-063) ────────────────────────────────────────────

const perHeadTotal = (perHead: string, headcount: number) => Number(perHead) * headcount;

export function depositDefault(perHead: string | null, headcount: number): string {
  return perHead === null ? "0.00" : perHeadTotal(perHead, headcount).toFixed(2);
}

export function depositHint(perHead: string | null, headcount: number): string {
  if (perHead === null) return "ร้านยังไม่ได้ตั้งมัดจำต่อคน · ใส่ 0 ได้";
  const total = totalFormat.format(perHeadTotal(perHead, headcount));
  return `ค่าเริ่ม ฿${shortBaht(perHead)} × ${headcount} คน = ฿${total} · ใส่ 0 ได้ (เพื่อน / ลูกค้าประจำ)`;
}

// ── confirm request form (P-3) ───────────────────────────────────────────────

export interface ConfirmValues {
  tableSeatIds: string[];
  /** HH:MM; null = no release. An earlier clock than the start is on the next day. */
  release: string | null;
  deposit: string;
}

export type ConfirmField = "tableSeatIds" | "release" | "deposit";
export type ConfirmErrors = Partial<Record<ConfirmField, string>>;

export function confirmValues(row: Reservation, perHead: string | null): ConfirmValues {
  return {
    tableSeatIds: [],
    release: wall(new Date(Date.parse(row.startsAt) + DEFAULT_RELEASE_MS).toISOString()).slice(11, 16),
    deposit: depositDefault(perHead, row.headcount),
  };
}

/** The release instant for a clock time; an earlier clock than the start is on the next day. */
function releaseInstant(row: Reservation, release: string): string {
  const start = wall(row.startsAt);
  const date = start.slice(0, 10);
  const day = release < start.slice(11, 16) ? new Date(Date.parse(`${date}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10) : date;
  return `${day}T${release}:00+07:00`;
}

export function toConfirmBody(row: Reservation, values: ConfirmValues): { body: ConfirmSeatRequest } | { errors: ConfirmErrors } {
  const errors: ConfirmErrors = {};
  const seats = ConfirmSeatRequestSchema.shape.tableSeatIds.safeParse(values.tableSeatIds);
  if (!seats.success) errors.tableSeatIds = seats.error.issues.map((issue) => issue.message).join(" · ");
  const releaseAt = values.release === null ? null : releaseInstant(row, values.release);
  if (releaseAt !== null && Date.parse(releaseAt) <= Date.parse(row.startsAt)) errors.release = "เวลาปล่อยโต๊ะต้องหลังเวลาจอง";
  const money = moneyOf(values.deposit);
  if ("error" in money) errors.deposit = money.error;
  if (Object.keys(errors).length > 0 || "error" in money) return { errors };
  return { body: ConfirmSeatRequestSchema.parse({ tableSeatIds: values.tableSeatIds, releaseAt, depositAmount: money.amount }) };
}

/** The busy-table hint reads the booking form's values: the request's start with the chosen release. */
export function busyValues(row: Reservation, values: ConfirmValues): BookingValues {
  const start = wall(row.startsAt);
  return {
    guestName: row.guestName,
    guestPhone: row.guestPhone ?? "",
    headcount: String(row.headcount),
    date: start.slice(0, 10),
    start: start.slice(11, 16),
    release: values.release,
    note: row.note ?? "",
    tableSeatIds: values.tableSeatIds,
  };
}

/** "คำขอจากเว็บ · วันนี้ 21:00 · 081-222-3333 · "note"" — วันนี้ on today's business date, else "19 ธ.ค. 20:00". */
export function requestInfo(row: Reservation, now: number, cutoff: string): string {
  const today = businessToday(new Date(now), cutoff) === businessToday(new Date(row.startsAt), cutoff);
  const when = today ? `วันนี้ ${formatInstantClock(row.startsAt)}` : formatShortDateTime(row.startsAt);
  const parts = ["คำขอจากเว็บ", when, ...(row.guestPhone ? [row.guestPhone] : []), ...(row.note ? [`"${row.note}"`] : [])];
  return parts.join(" · ");
}

// ── whole bar (P-5, P-6) ─────────────────────────────────────────────────────

export interface WholeBarValues {
  fee: string;
  deposit: string;
}

export type WholeBarErrors = Partial<Record<keyof WholeBarValues, string>>;

export function toWholeBarBody(values: WholeBarValues): { body: ConfirmWholeBar } | { errors: WholeBarErrors } {
  const fee = moneyOf(values.fee);
  const deposit = moneyOf(values.deposit);
  if ("amount" in fee && "amount" in deposit) return { body: { feeAmount: fee.amount, depositAmount: deposit.amount } };
  return { errors: { ...("error" in fee ? { fee: fee.error } : {}), ...("error" in deposit ? { deposit: deposit.error } : {}) } };
}

/** The whole bar's end; a request always carries one (ReservationRequestWriteSchema), so a missing one is a broken row. */
function endOf(row: Reservation): string {
  if (row.endsAt === null) throw new Error(`whole-bar reservation ${row.id} has no endsAt`);
  return row.endsAt;
}

export const wholeBarTitle = (row: Reservation) => `ยืนยันเหมาร้าน · ${dayTitle(bangkokDate(row.startsAt))}`;

export function wholeBarInfo(row: Reservation): string {
  const who = row.note ? `${row.guestName} · ${row.note} ${row.headcount} คน` : `${row.guestName} · ${row.headcount} คน`;
  return `${who} · ${formatInstantClock(row.startsAt)}–${formatInstantClock(endOf(row))} · คำขอจากเว็บ`;
}

/** GET /reservations is [from, to): +1 min keeps a booking that starts exactly at the end, which the server counts. */
export function nightRange(row: Reservation): { from: string; to: string } {
  return {
    from: new Date(Date.parse(row.startsAt) - LONGEST_RELEASE_MS).toISOString(),
    to: new Date(Date.parse(endOf(row)) + MINUTE_MS).toISOString(),
  };
}

function windowOf(row: Reservation): [number, number] {
  const start = Date.parse(row.startsAt);
  const end = row.scope === "whole_bar" ? row.endsAt : row.releaseAt;
  return [start, end === null ? start : Date.parse(end)];
}

/** Booked / arrived rows whose window meets the whole bar's [start, end] (both ends counted), earliest first. */
export function nightOverlaps(request: Reservation, rows: readonly Reservation[]): Reservation[] {
  const [from, to] = windowOf(request);
  return rows
    .filter((row) => row.id !== request.id && (row.status === "booked" || row.status === "arrived"))
    .filter((row) => {
      const [start, end] = windowOf(row);
      return start <= to && from <= end;
    })
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

export type ServerOverlap = ReservationConflictData["overlapping"][number];

export interface OverlapItem {
  id: string;
  head: string;
  detail: string;
  /** The row to cancel or move; null for an arrived booking or one only the server named. */
  actionable: Reservation | null;
}

/**
 * The night's list: seat rows from the night query, plus entries only the server's 409 named (listed without
 * buttons until the refetch carries them). A whole bar among them is the whole-bar conflict, not a list item.
 */
export function overlapItems(nightRows: readonly Reservation[], server: readonly ServerOverlap[]): OverlapItem[] {
  const fromRows = nightRows
    .filter((row) => row.scope === "seats")
    .map((row) => ({
      id: row.id,
      head: `${formatInstantClock(row.startsAt)} · ${row.guestName}`,
      detail: `${row.seats.map((seat) => seat.label).join(" + ")} · ${depositText(row)}`,
      actionable: row.status === "booked" ? row : null,
    }));
  const onlyServer = server
    .filter((entry) => entry.seats.length > 0 && !nightRows.some((row) => row.id === entry.id))
    .map((entry) => ({ id: entry.id, head: `${formatInstantClock(entry.startsAt)} · ${entry.guestName}`, detail: entry.seats.join(" + "), actionable: null }));
  return [...fromRows, ...onlyServer];
}

export const wholeBarBlocked = (nightRows: readonly Reservation[]) => nightRows.some((row) => row.scope === "whole_bar");

/** P-6: what was done in the dialog, in order — "ยกเลิก คุณพี", "ย้าย คุณคิว". */
export function clearedText(done: readonly string[], left: number): string | null {
  const last = done.at(-1);
  if (last === undefined) return null;
  return left > 0 ? `${last} แล้ว · เหลือ ${left} รายการ` : `จัดการครบแล้ว: ${done.join(" · ")} — ยืนยันเหมาร้านได้`;
}

export function wholeBarButton(left: number, phone: boolean): string {
  if (left === 0) return "ยืนยันเหมาร้าน";
  return phone ? `ยืนยัน (เหลือ ${left})` : `ยืนยันเหมาร้าน (เหลือ ${left} รายการ)`;
}

// ── refusals → Alert (P-5, P-7) ──────────────────────────────────────────────

export interface Notice {
  tone: "danger" | "warning";
  title: string;
  body: string | null;
}

export type Refusal =
  /** 403: the app already toasted it. */
  | { kind: "silent" }
  /** Answered on another device: both actions stay off and the list refetches. */
  | { kind: "taken"; notice: Notice }
  | { kind: "notice"; notice: Notice }
  /** Whole bar: a ticketed event or a booked whole bar holds the night — confirm stays off (P-6). */
  | { kind: "blocked"; notice: Notice }
  /** Whole bar: the bookings in the way, as the server named them. */
  | { kind: "overlaps"; entries: ServerOverlap[] };

const TAKEN: Notice = {
  tone: "warning",
  title: "คำขอนี้ไม่ได้รอยืนยันแล้ว",
  body: "มีคนยืนยันหรือปฏิเสธไปแล้วจากอีกเครื่อง — กด ยกเลิก แล้วดูสถานะล่าสุดในรายการ",
};
export const WHOLE_BAR_TAKEN: Notice = { tone: "danger", title: "มีงานเหมาร้านที่ยืนยันแล้วในช่วงนี้", body: "ปฏิเสธคำขอนี้ หรือคุยกับลูกค้าเปลี่ยนวัน" };
const TICKETED: Notice = { tone: "danger", title: "ยืนยันไม่ได้ — มีอีเวนต์ขายตั๋วในช่วงนี้", body: "ปฏิเสธคำขอนี้ หรือเลื่อนอีเวนต์ก่อน" };

function common(error: unknown): Refusal | null {
  if (isPermissionDenied(error)) return { kind: "silent" };
  if (!(error instanceof ApiError) || error.code === "NETWORK_ERROR") {
    return { kind: "notice", notice: { tone: "danger", title: "บันทึกไม่สำเร็จ — ลองอีกครั้ง", body: null } };
  }
  if (error.code === "RESERVATION_NOT_OPEN") return { kind: "taken", notice: TAKEN };
  return null;
}

const serverMessage = (error: unknown): Refusal => ({
  kind: "notice",
  notice: { tone: "danger", title: error instanceof ApiError ? error.message : "บันทึกไม่สำเร็จ — ลองอีกครั้ง", body: null },
});

/** A seat confirm or a decline, refused. */
export function requestRefusal(error: unknown, row: Reservation): Refusal {
  const shared = common(error);
  if (shared) return shared;
  if (error instanceof ApiError && error.code === "RESERVATION_CONFLICT") {
    const body = `${dayTitle(bangkokDate(row.startsAt))} ยืนยันเหมาร้านแล้ว · กด ปฏิเสธ แล้วแจ้งลูกค้าให้เลือกวันอื่น`;
    return { kind: "notice", notice: { tone: "danger", title: "ยืนยันไม่ได้ — ช่วงเวลานี้มีงานเหมาร้าน", body } };
  }
  return serverMessage(error);
}

/** A whole-bar confirm, refused: the 409 data is the truth (PS6). */
export function wholeBarRefusal(error: unknown): Refusal {
  const shared = common(error);
  if (shared) return shared;
  if (!(error instanceof ApiError) || error.code !== "RESERVATION_CONFLICT") return serverMessage(error);
  const data = ReservationConflictDataSchema.safeParse(error.data);
  // A conflict without the PS6 data still has to reach the dialog: show the server's own message.
  if (!data.success) return serverMessage(error);
  const { overlapping } = data.data;
  if (overlapping.length === 0) return { kind: "blocked", notice: TICKETED };
  if (overlapping.some((entry) => entry.seats.length === 0)) return { kind: "blocked", notice: WHOLE_BAR_TAKEN };
  return { kind: "overlaps", entries: overlapping };
}

/** The Alert a refusal shows; 403 (toasted by the app) and the overlap list show none. */
export function noticeOf(refusal: Refusal | null): Notice | null {
  return refusal && (refusal.kind === "notice" || refusal.kind === "taken" || refusal.kind === "blocked") ? refusal.notice : null;
}
