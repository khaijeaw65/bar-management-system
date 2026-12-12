"use client";

import { useBookingClock } from "@/hooks/useBookingClock";
import { useReservations } from "@/hooks/useReservations";
import { dayTitle } from "../_lib/day";

export function BookingsScreen() {
  const now = useBookingClock();
  const { bounds } = useReservations("today", now);

  return (
    <div className="flex items-center gap-2">
      <h1 className="flex-1 text-title">{bounds ? `การจอง · ${dayTitle(bounds.date)}` : "การจอง"}</h1>
    </div>
  );
}
