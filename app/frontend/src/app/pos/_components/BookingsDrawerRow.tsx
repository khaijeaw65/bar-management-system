import type { Reservation, TableSummary } from "@bar/contracts";
import { GuestCell } from "@/components/reservations/GuestCell";
import { RowActions } from "@/components/reservations/RowActions";
import { AccentBar } from "@/components/reservations/AccentBar";
import { WarningBadge } from "@/components/reservations/WarningBadge";
import type { BookingActions } from "@/hooks/useBookingActions";
import { releaseText, timeText } from "@/lib/reservations/rows";
import { warningOf } from "@/lib/reservations/warning";

interface BookingsDrawerRowProps {
  row: Reservation;
  now: number;
  tables: TableSummary[];
  actions: BookingActions;
}

export function BookingsDrawerRow({ row, now, tables, actions }: Readonly<BookingsDrawerRowProps>) {
  const warning = warningOf(row, now);
  return (
    <div className="relative flex flex-col gap-2 rounded-card bg-surface-card p-3">
      <AccentBar warning={warning} />
      <div className="flex items-start justify-between gap-2">
        <span className="font-semibold tabular-nums">{`${timeText(row, false)} ${releaseText(row)}`}</span>
        {warning ? <WarningBadge warning={warning} /> : null}
      </div>
      <GuestCell row={row} withDeposit onCollect={actions.startPayment} />
      <RowActions row={row} now={now} tables={tables} actions={actions} align="start" />
    </div>
  );
}
