"use client";

import { useBookingClock } from "@/hooks/useBookingClock";
import { useReservations } from "@/hooks/useReservations";
import { usePermissions } from "@/lib/permissions/usePermissions";

// P-7, P-9: today's bookings for the POS shell (warnings, counter) and the floor — only for reservation:write holders.
export function useTodayBookings() {
  const { status, can } = usePermissions();
  const allowed = status === "ready" && can("reservation:write");
  const now = useBookingClock();
  const { venue, list } = useReservations("today", now, allowed);
  return { allowed, now, venue, list };
}
