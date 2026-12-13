"use client";

import type { Reservation, ReservationDepositStatus } from "@bar/contracts";
import { useDepositPerHead } from "@/hooks/useDepositPerHead";
import { feeText } from "@/lib/reservations/payment";
import { rowDepositText } from "@/lib/reservations/rows";
import type { BadgeTone } from "./BookingBadge";
import { MoneyBadge, type OnCollect } from "./MoneyBadge";

function toneOf(status: ReservationDepositStatus | null): BadgeTone {
  if (status === "paid" || status === "applied") return "success";
  if (status === "pending") return "warning";
  return "neutral";
}

interface DepositBadgeProps {
  row: Reservation;
  onCollect?: OnCollect;
  /** In the guest line: the fee badge follows after " · " (P-2). */
  inline?: boolean;
}

// The deposit badge, and a whole bar's fee badge beside it (BRIEF-136 P-2).
export function DepositBadge({ row, onCollect, inline = false }: Readonly<DepositBadgeProps>) {
  const perHead = useDepositPerHead();
  const fee = feeText(row);
  const deposit = <MoneyBadge row={row} kind="deposit" text={rowDepositText(row, perHead)} tone={toneOf(row.depositStatus)} onCollect={onCollect} />;
  if (fee === null) return deposit;
  const feeBadge = <MoneyBadge row={row} kind="fee" text={fee} tone={toneOf(row.feeStatus)} onCollect={onCollect} />;
  if (inline) return <>{deposit}{" · "}{feeBadge}</>;
  return <span className="flex flex-wrap gap-1">{deposit}{feeBadge}</span>;
}
