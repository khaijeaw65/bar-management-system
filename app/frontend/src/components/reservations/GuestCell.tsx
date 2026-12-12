"use client";

import type { Reservation } from "@bar/contracts";
import { useDepositPerHead } from "@/hooks/useDepositPerHead";
import { rowDepositText, whereText } from "@/lib/reservations/rows";
import { BookingBadge } from "./BookingBadge";

// P-3: "คุณบี · 6 คน" + จากเว็บ / เหมาร้าน, then where; below 1100 px (and on cards) the deposit joins that line.
export function GuestCell({ row, withDeposit }: Readonly<{ row: Reservation; withDeposit: boolean }>) {
  const where = whereText(row);
  const perHead = useDepositPerHead();
  const deposit = rowDepositText(row, perHead);
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold">{row.guestName}</span>
        <span className="text-small text-text-muted">· {row.headcount} คน</span>
        {row.source === "guest" ? <BookingBadge tone="info">จากเว็บ</BookingBadge> : null}
        {row.scope === "whole_bar" ? <BookingBadge tone="accent">เหมาร้าน</BookingBadge> : null}
      </div>
      <span className="truncate text-small text-text-muted">{withDeposit ? `${where} · ${deposit}` : where}</span>
    </div>
  );
}
