import type { Reservation } from "@bar/contracts";
import { WarningBadge } from "@/components/reservations/WarningBadge";
import type { Warning } from "@/lib/reservations/warning";
import { statusChip } from "@/lib/reservations/rows";
import { BookingBadge } from "./BookingBadge";

export function StatusCell({ row, warning }: Readonly<{ row: Reservation; warning: Warning | null }>) {
  const chip = statusChip(row);
  return (
    <div className="flex flex-col items-start gap-1">
      <BookingBadge tone={chip.tone} dot>
        {chip.label}
      </BookingBadge>
      {warning ? <WarningBadge warning={warning} /> : null}
    </div>
  );
}
