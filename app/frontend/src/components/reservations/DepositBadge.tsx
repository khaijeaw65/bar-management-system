import type { Reservation } from "@bar/contracts";
import { depositText } from "@/lib/reservations/rows";
import { BookingBadge, type BadgeTone } from "./BookingBadge";

function toneOf(row: Reservation): BadgeTone {
  if (row.depositStatus === "paid" || row.depositStatus === "applied") return "success";
  if (row.depositStatus === "pending") return "warning";
  return "neutral";
}

export function DepositBadge({ row }: Readonly<{ row: Reservation }>) {
  return <BookingBadge tone={toneOf(row)}>{depositText(row)}</BookingBadge>;
}
