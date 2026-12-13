"use client";

import type { Reservation } from "@bar/contracts";
import { useDepositPerHead } from "@/hooks/useDepositPerHead";
import { rowDepositText } from "@/lib/reservations/rows";
import { BookingBadge, type BadgeTone } from "./BookingBadge";

function toneOf(row: Reservation): BadgeTone {
  if (row.depositStatus === "paid" || row.depositStatus === "applied") return "success";
  if (row.depositStatus === "pending") return "warning";
  return "neutral";
}

export function DepositBadge({ row }: Readonly<{ row: Reservation }>) {
  const perHead = useDepositPerHead();
  return <BookingBadge tone={toneOf(row)}>{rowDepositText(row, perHead)}</BookingBadge>;
}
