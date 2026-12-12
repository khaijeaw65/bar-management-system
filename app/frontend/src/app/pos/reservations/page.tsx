"use client";

import { BookingsScreen } from "./_components/BookingsScreen";
import { useBookingsAccess } from "./_hooks/useBookingsAccess";

// BRIEF-116: การจอง lands on tonight's bookings (W4); events moved to its own sub-tab.
export default function ReservationsPage() {
  const allowed = useBookingsAccess();
  return allowed ? <BookingsScreen /> : null;
}
