"use client";

import { Button } from "@heroui/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import { BookingActionsHost } from "@/components/reservations/BookingActionsHost";
import { BookingDialog } from "@/components/reservations/dialog/BookingDialog";
import { RowActions } from "@/components/reservations/RowActions";
import { useBookingActions } from "@/hooks/useBookingActions";
import { useBookingClock } from "@/hooks/useBookingClock";
import { PHONE_QUERY, useMedia } from "@/hooks/useMedia";
import { useReservations } from "@/hooks/useReservations";
import { useTables } from "@/hooks/useStaffCalls";
import type { BookingRange } from "@/lib/reservations/range";
import { filterCounts, type BookingFilter } from "@/lib/reservations/rows";
import { dayTitle } from "@/lib/reservations/day";
import { BookingsBody } from "./BookingsBody";
import { BookingsToolbar } from "./BookingsToolbar";

// bk ·1: header, range + chips, rows with their action group; the hint under them.
export function BookingsScreen() {
  const now = useBookingClock();
  const [range, setRange] = useState<BookingRange>("today");
  const [filter, setFilter] = useState<BookingFilter>("all");
  const [creating, setCreating] = useState(false);
  const { venue, bounds, list } = useReservations(range, now);
  const tables = useTables().data?.items ?? [];
  const rows = list.data ?? [];
  const actions = useBookingActions();
  const phone = useMedia(PHONE_QUERY);
  const create = () => setCreating(true);
  // BRIEF-136 P-7: once nothing waits to be refunded or forfeited (last resolve, or a range change), back to ทั้งหมด.
  if (filter === "resolve" && list.data !== undefined && filterCounts(list.data).resolve === 0) setFilter("all");

  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-title">{bounds ? `การจอง · ${dayTitle(bounds.date)}` : "การจอง"}</h1>
        <Button onPress={create}>
          <Plus aria-hidden size={16} />
          จองโต๊ะ
        </Button>
      </div>
      <BookingsToolbar rows={rows} range={range} filter={filter} onRange={setRange} onFilter={setFilter} />
      <BookingsBody
        data={list.data}
        failed={list.isError || venue.isError}
        onRetry={() => void (venue.isError ? venue.refetch() : list.refetch())}
        filter={filter}
        now={now}
        today={range === "today"}
        onCreate={create}
        actions={(row) => <RowActions row={row} now={now} tables={tables} actions={actions} align={phone ? "start" : "end"} />}
        onCollect={actions.startPayment}
      />
      {venue.data ? (
        <p className="text-small text-text-muted">
          รายการที่ต้องดูขึ้นบนสุด · walk-in ไม่ถูกบล็อก — โต๊ะที่มีการจองใน {venue.data.bookingShowBeforeMin} นาทีขึ้นป้ายที่หน้าโต๊ะ · ไม่ปล่อยโต๊ะเอง
        </p>
      ) : null}
      {creating ? <BookingDialog editing={null} now={now} tables={tables} rows={rows} onClose={() => setCreating(false)} /> : null}
      <BookingActionsHost actions={actions} now={now} tables={tables} rows={rows} />
    </>
  );
}
