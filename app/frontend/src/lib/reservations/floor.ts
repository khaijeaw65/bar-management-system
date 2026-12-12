import type { Reservation } from "@bar/contracts";
import { formatInstantClock } from "@/lib/utils/business-date";
import { warningOf, type Warning } from "./warning";

// BRIEF-116 P-9: a tile shows its earliest booked row once it is within the venue's show-before minutes, or warned.
export interface FloorBooking {
  line: string;
  warning: Warning | null;
}

function shows(row: Reservation, seatId: string, now: number, showBeforeMin: number): boolean {
  if (row.status !== "booked" || !row.seats.some((seat) => seat.id === seatId)) return false;
  return Date.parse(row.startsAt) - showBeforeMin * 60_000 <= now || warningOf(row, now) !== null;
}

function lineOf(row: Reservation, seatId: string, now: number): string {
  const others = row.seats.filter((seat) => seat.id !== seatId).map((seat) => seat.label);
  const together = others.length > 0 ? ` (รวม ${others.join(" + ")})` : "";
  const start = `จอง ${formatInstantClock(row.startsAt)}`;
  if (warningOf(row, now) === "late" && row.releaseAt !== null) {
    return `${start} · ${row.guestName} · ปล่อย ${formatInstantClock(row.releaseAt)}${together}`;
  }
  return `${start} · ${row.guestName} ${row.headcount} คน${together}`;
}

export function floorBooking(rows: readonly Reservation[], seatId: string, now: number, showBeforeMin: number): FloorBooking | null {
  const row = rows
    .filter((entry) => shows(entry, seatId, now, showBeforeMin))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
  return row ? { line: lineOf(row, seatId, now), warning: warningOf(row, now) } : null;
}
