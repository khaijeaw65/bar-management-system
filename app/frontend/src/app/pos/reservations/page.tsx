import { redirect } from "next/navigation";

// BRIEF-111 P-1: การจอง opens on อีเวนต์ until the bookings list exists (W4).
export default function ReservationsPage() {
  redirect("/pos/reservations/events");
}
