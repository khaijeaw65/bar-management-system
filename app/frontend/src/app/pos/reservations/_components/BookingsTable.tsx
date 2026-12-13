import type { Reservation } from "@bar/contracts";
import type { ReactNode } from "react";
import { warningAccent } from "@/components/reservations/WarningBadge";
import { warningOf } from "@/lib/reservations/warning";
import { cn } from "@/lib/utils/cn";
import { releaseText, timeText } from "@/lib/reservations/rows";
import { DepositBadge } from "@/components/reservations/DepositBadge";
import { GuestCell } from "@/components/reservations/GuestCell";
import { StatusCell } from "@/components/reservations/StatusCell";
import type { OnCollect } from "@/components/reservations/MoneyBadge";

const head = "border-b border-line px-3 py-2 text-left text-label text-text-muted";
const cell = "border-b border-line-hairline px-3 py-2 align-middle";

export interface BookingRowsProps {
  rows: Reservation[];
  now: number;
  /** 7 วัน / เดือนนี้: the date joins the time cell (P-2). */
  withDate: boolean;
  /** ≥ 1100 px: the deposit has its own column (P-3). */
  wide: boolean;
  actions: (row: Reservation) => ReactNode;
  /** BRIEF-136 P-2: a money badge the person may collect opens the deposit / fee sheet. */
  onCollect: OnCollect;
}

// bk ·1, ·30, ·31: fixed layout so long names truncate at 1024.
export function BookingsTable({ rows, now, withDate, wide, actions, onCollect }: Readonly<BookingRowsProps>) {
  return (
    <div className="overflow-x-auto rounded-card bg-surface-card">
      <table aria-label="รายการจอง" className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th scope="col" className={cn(head, withDate ? "w-32" : "w-28")}>เวลา · ปล่อย</th>
            <th scope="col" className={head}>ลูกค้า · ที่นั่ง</th>
            {wide ? <th scope="col" className={cn(head, "w-44")}>มัดจำ</th> : null}
            <th scope="col" className={cn(head, "w-36")}>สถานะ</th>
            <th scope="col" className={cn(head, "w-84 text-right")}>ทำรายการ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className={cn(cell, "tabular-nums", warningAccent(warningOf(row, now)))}>
                <div className="font-semibold">{timeText(row, withDate)}</div>
                <div className="text-small text-text-muted">{releaseText(row)}</div>
              </td>
              <td className={cell}><GuestCell row={row} withDeposit={!wide} onCollect={onCollect} /></td>
              {wide ? <td className={cell}><DepositBadge row={row} onCollect={onCollect} /></td> : null}
              <td className={cell}><StatusCell row={row} warning={warningOf(row, now)} /></td>
              <td className={cell}>{actions(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
