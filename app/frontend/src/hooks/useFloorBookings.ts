"use client";

import type { TableSummary } from "@bar/contracts";
import { floorBooking, type FloorBooking } from "@/lib/reservations/floor";
import { useTodayBookings } from "./useTodayBookings";

// P-9: the booking line per seat from the shared today query; bookingShowBeforeMin from GET /venue (DR-058).
export function useFloorBookings(seats: readonly TableSummary[]): ReadonlyMap<string, FloorBooking> {
  const { allowed, now, venue, list } = useTodayBookings();
  const lines = new Map<string, FloorBooking>();
  if (!allowed || !list.data || !venue.data) return lines;
  for (const seat of seats) {
    const booking = floorBooking(list.data, seat.id, now, venue.data.bookingShowBeforeMin);
    if (booking) lines.set(seat.id, booking);
  }
  return lines;
}
