"use client";

import type { TableSummary } from "@bar/contracts";
import type { FloorBooking } from "@/lib/reservations/floor";
import { TableCard } from "./TableCard";

export function SeatSection({
  title,
  seats,
  now,
  selectedId,
  pending,
  bookings,
  onSeat,
  onAcknowledge,
}: Readonly<{
  title: string;
  seats: TableSummary[];
  now: number | null;
  selectedId: string | null;
  pending: ReadonlyMap<string, number>;
  bookings: ReadonlyMap<string, FloorBooking>;
  onSeat: (seat: TableSummary) => void;
  onAcknowledge: (seatId: string) => void;
}>) {
  if (seats.length === 0) return null;
  const counter = seats[0]?.kind === "counter";

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-subhead text-text-muted">{title}</h2>
      <div
        className={
          counter
            ? "grid grid-cols-[repeat(auto-fill,7.5rem)] gap-3"
            : "grid grid-cols-2 gap-3 pt-1 sm:grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))]"
        }
      >
        {seats.map((seat) => (
          <TableCard
            key={seat.id}
            seat={seat}
            now={now}
            selected={seat.currentVisit?.id === selectedId}
            pendingOrders={seat.currentVisit ? (pending.get(seat.id) ?? 0) : 0}
            booking={bookings.get(seat.id) ?? null}
            onPress={() => onSeat(seat)}
            onAcknowledge={() => onAcknowledge(seat.id)}
          />
        ))}
      </div>
    </section>
  );
}
