import { AccentBar } from "@/components/reservations/AccentBar";
import { warningOf } from "@/lib/reservations/warning";
import { releaseText, timeText } from "@/lib/reservations/rows";
import type { BookingRowsProps } from "./BookingsTable";
import { GuestCell } from "@/components/reservations/GuestCell";
import { StatusCell } from "@/components/reservations/StatusCell";

// pos390 ·1–2: one card per booking, the same action group under it.
export function BookingCards({ rows, now, withDate, actions, onCollect }: Readonly<Omit<BookingRowsProps, "wide">>) {
  return (
    <ul aria-label="รายการจอง" className="flex flex-col gap-2">
      {rows.map((row) => (
        <li key={row.id} className="relative flex flex-col gap-2 rounded-card bg-surface-card p-3">
          <AccentBar warning={warningOf(row, now)} />
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col">
              <span className="font-semibold tabular-nums">{timeText(row, withDate)}</span>
              <span className="text-small text-text-muted">{releaseText(row)}</span>
            </div>
            <StatusCell row={row} warning={warningOf(row, now)} />
          </div>
          <GuestCell row={row} withDeposit onCollect={onCollect} />
          {actions(row)}
        </li>
      ))}
    </ul>
  );
}
