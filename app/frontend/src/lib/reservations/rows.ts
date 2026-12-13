import type { Reservation, ReservationDepositStatus } from "@bar/contracts";
import { byUrgency, seatLabels } from "@/lib/reservations/warning";
import { formatInstantClock, formatShortDateTime } from "@/lib/utils/business-date";

// BRIEF-116 P-3: what one booking row says. W4 lists requested / booked / arrived only.
// BRIEF-136 P-7: "resolve" = cancelled bookings whose deposit or fee is still paid (owner chip, not in FILTERS).
export type BookingFilter = "all" | "requested" | "booked" | "arrived" | "resolve";

export const FILTERS: ReadonlyArray<{ value: BookingFilter; label: string }> = [
  { value: "all", label: "ทั้งหมด" },
  { value: "requested", label: "รอยืนยัน" },
  { value: "booked", label: "จองแล้ว" },
  { value: "arrived", label: "มาแล้ว" },
];

const LISTED = new Set<Reservation["status"]>(["requested", "booked", "arrived"]);

export function listedRows(rows: readonly Reservation[]): Reservation[] {
  return rows.filter((row) => LISTED.has(row.status));
}

/** P-7: a cancelled booking whose deposit or fee is still paid waits for an owner to refund or forfeit it. */
export function resolveRows(rows: readonly Reservation[]): Reservation[] {
  return rows.filter((row) => row.status === "cancelled" && (row.depositStatus === "paid" || row.feeStatus === "paid"));
}

export function filterCounts(rows: readonly Reservation[]): Record<BookingFilter, number> {
  const listed = listedRows(rows);
  const count = (status: Reservation["status"]) => listed.filter((row) => row.status === status).length;
  return {
    all: listed.length,
    requested: count("requested"),
    booked: count("booked"),
    arrived: count("arrived"),
    resolve: resolveRows(rows).length,
  };
}

/** The chip's rows, most urgent first (late, soon, start, id); the resolve chip's cancelled rows by start. */
export function visibleRows(rows: readonly Reservation[], filter: BookingFilter, now: number): Reservation[] {
  if (filter === "resolve") return resolveRows(rows).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id));
  const listed = listedRows(rows).filter((row) => filter === "all" || row.status === filter);
  return listed.sort(byUrgency(now));
}

/** "19:00" today; "10 ธ.ค. 19:00" when the range spans days. */
export function timeText(row: Reservation, withDate: boolean): string {
  return withDate ? formatShortDateTime(row.startsAt) : formatInstantClock(row.startsAt);
}

/** "ปล่อย 19:45" · whole bar "ถึง 02:00" · nothing when open-ended. */
export function releaseText(row: Reservation): string {
  if (row.scope === "whole_bar") return row.endsAt === null ? "" : `ถึง ${formatInstantClock(row.endsAt)}`;
  return row.releaseAt === null ? "" : `ปล่อย ${formatInstantClock(row.releaseAt)}`;
}

/** "T2 + T3" · "ยังไม่จัดโต๊ะ" · whole bar: its note or "ทั้งร้าน". */
export function whereText(row: Reservation): string {
  if (row.scope === "whole_bar") return row.note ?? "ทั้งร้าน";
  return row.seats.length === 0 ? "ยังไม่จัดโต๊ะ" : seatLabels(row);
}

export const DEPOSIT_WORD: Record<ReservationDepositStatus, string> = {
  pending: "รอสลิป",
  paid: "จ่ายแล้ว",
  applied: "ใช้แล้ว",
  refunded: "คืนแล้ว",
  forfeited: "ริบแล้ว",
};

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const satang = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "600.00" → "600"; "600.50" → "600.50" (amounts without satang when whole). */
export function shortBaht(amount: string): string {
  const value = Number(amount);
  return Number.isInteger(value) ? whole.format(value) : satang.format(value);
}

export function depositText(row: Reservation): string {
  if (row.depositStatus === null || row.depositAmount === null) return "ไม่เก็บมัดจำ";
  return `มัดจำ ฿${shortBaht(row.depositAmount)} ${DEPOSIT_WORD[row.depositStatus]}`;
}

/**
 * BRIEF-129 P-2: the one deposit text for every row kind (table, cards, drawer). A seat request shows the venue's
 * starting deposit (per head × headcount, DR-063), a whole-bar request "—" (the owner sets the amount on confirm).
 */
export function rowDepositText(row: Reservation, perHead: string | null): string {
  if (row.status !== "requested") return depositText(row);
  if (row.scope === "whole_bar") return "—";
  return perHead === null ? "ไม่เก็บมัดจำ" : `ค่าเริ่ม ฿${shortBaht((Number(perHead) * row.headcount).toFixed(2))}`;
}

export type ChipTone = "info" | "success" | "warning" | "neutral";

export function statusChip(row: Reservation): { label: string; tone: ChipTone } {
  if (row.status === "arrived") return { label: "มาแล้ว", tone: "success" };
  if (row.status === "cancelled") return { label: "ยกเลิกแล้ว", tone: "neutral" };
  if (row.status === "requested") return { label: row.scope === "whole_bar" ? "รอเจ้าของติดต่อกลับ" : "รอยืนยัน", tone: "warning" };
  return { label: "จองแล้ว", tone: "info" };
}
