"use client";

import type { Reservation } from "@bar/contracts";
import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useBookingClock } from "@/hooks/useBookingClock";
import { useReservations } from "@/hooks/useReservations";
import { useTables } from "@/hooks/useStaffCalls";
import type { BookingRange } from "@/lib/reservations/range";
import { dayTitle } from "../_lib/day";
import type { BookingFilter } from "@/lib/reservations/rows";
import { BookingsBody } from "./BookingsBody";
import { BookingsToolbar } from "./BookingsToolbar";
import { BookingDialog } from "@/components/reservations/dialog/BookingDialog";

// bk ·1: header, range + chips, rows; the hint under them.
export function BookingsScreen() {
  const now = useBookingClock();
  const [range, setRange] = useState<BookingRange>("today");
  const [filter, setFilter] = useState<BookingFilter>("all");
  const { venue, bounds, list } = useReservations(range, now);
  const tables = useTables();
  /** The open booking dialog: a new booking (null) or the one being edited. */
  const [editing, setEditing] = useState<{ row: Reservation | null } | null>(null);
  const create = () => setEditing({ row: null });

  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-title">{bounds ? `การจอง · ${dayTitle(bounds.date)}` : "การจอง"}</h1>
        <Button onPress={create}>
          <Plus aria-hidden size={16} />
          จองโต๊ะ
        </Button>
      </div>
      <BookingsToolbar rows={list.data ?? []} range={range} filter={filter} onRange={setRange} onFilter={setFilter} />
      <BookingsBody
        data={list.data}
        failed={list.isError || venue.isError}
        onRetry={() => void (venue.isError ? venue.refetch() : list.refetch())}
        filter={filter}
        now={now}
        today={range === "today"}
        onCreate={create}
        actions={() => null}
      />
      {venue.data ? (
        <p className="text-small text-text-muted">
          รายการที่ต้องดูขึ้นบนสุด · walk-in ไม่ถูกบล็อก — โต๊ะที่มีการจองใน {venue.data.bookingShowBeforeMin} นาทีขึ้นป้ายที่หน้าโต๊ะ · ไม่ปล่อยโต๊ะเอง
        </p>
      ) : null}
      {editing ? (
        <BookingDialog editing={editing.row} now={now} tables={tables.data?.items ?? []} rows={list.data ?? []} onClose={() => setEditing(null)} />
      ) : null}
    </>
  );
}
