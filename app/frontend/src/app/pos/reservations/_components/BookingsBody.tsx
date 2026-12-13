"use client";

import type { Reservation } from "@bar/contracts";
import { Skeleton } from "@heroui/react";
import type { ReactNode } from "react";
import type { OnCollect } from "@/components/reservations/MoneyBadge";
import { LoadError } from "@/components/ui/LoadError";
import { PHONE_QUERY, useMedia } from "@/hooks/useMedia";
import { visibleRows, type BookingFilter } from "@/lib/reservations/rows";
import { BookingCards } from "./BookingCards";
import { BookingsEmpty } from "./BookingsEmpty";
import { BookingsTable } from "./BookingsTable";

function Loading() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดการจอง" className="flex flex-col gap-2">
      {[0, 1, 2, 3, 4].map((key) => (
        <Skeleton key={key} className="h-14 w-full rounded-lg" />
      ))}
    </div>
  );
}

interface BookingsBodyProps {
  /** undefined while loading. */
  data: Reservation[] | undefined;
  failed: boolean;
  onRetry: () => void;
  filter: BookingFilter;
  now: number;
  today: boolean;
  onCreate: () => void;
  actions: (row: Reservation) => ReactNode;
  onCollect: OnCollect;
}

// bk ·1, ·9, ·10, error: rows, or the state that replaces them.
export function BookingsBody({ data, failed, onRetry, filter, now, today, onCreate, actions, onCollect }: Readonly<BookingsBodyProps>) {
  const phone = useMedia(PHONE_QUERY);
  const wide = useMedia("(min-width: 1100px)");
  if (failed) return <LoadError title="โหลดการจองไม่สำเร็จ" description="การเตือน 5 นาทีหยุดจนกว่าจะโหลดได้ — ลองอีกครั้ง" onRetry={onRetry} />;
  if (data === undefined) return <Loading />;

  const rows = visibleRows(data, filter, now);
  // BRIEF-136 P-7: the resolve chip lists cancelled rows, so "nothing listed" is not "no bookings" there.
  if (filter !== "resolve" && visibleRows(data, "all", now).length === 0) return <BookingsEmpty today={today} onCreate={onCreate} />;
  if (rows.length === 0) return <p className="py-8 text-center text-text-muted">ไม่มีการจองในตัวกรองนี้</p>;
  return phone ? (
    <BookingCards rows={rows} now={now} withDate={!today} actions={actions} onCollect={onCollect} />
  ) : (
    <BookingsTable rows={rows} now={now} withDate={!today} wide={wide} actions={actions} onCollect={onCollect} />
  );
}
