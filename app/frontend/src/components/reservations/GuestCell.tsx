"use client";

import type { Reservation } from "@bar/contracts";
import { whereText } from "@/lib/reservations/rows";
import { BookingBadge } from "./BookingBadge";
import { DepositBadge } from "./DepositBadge";
import type { OnCollect } from "./MoneyBadge";

interface GuestCellProps {
  row: Reservation;
  withDeposit: boolean;
  onCollect?: OnCollect;
}

// P-3: "คุณบี · 6 คน" + จากเว็บ / เหมาร้าน, then where; below 1100 px (and on cards) the money badges join that line
// after "{where} · " and wrap rather than truncate (BRIEF-136 P-2).
export function GuestCell({ row, withDeposit, onCollect }: Readonly<GuestCellProps>) {
  const where = whereText(row);
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold">{row.guestName}</span>
        <span className="text-small text-text-muted">· {row.headcount} คน</span>
        {row.source === "guest" ? <BookingBadge tone="info">จากเว็บ</BookingBadge> : null}
        {row.scope === "whole_bar" ? <BookingBadge tone="accent">เหมาร้าน</BookingBadge> : null}
      </div>
      {withDeposit ? (
        <span className="text-small leading-6 text-text-muted">
          {`${where} · `}
          <DepositBadge row={row} onCollect={onCollect} inline />
        </span>
      ) : (
        <span className="truncate text-small text-text-muted">{where}</span>
      )}
    </div>
  );
}
