"use client";

import type { Reservation } from "@bar/contracts";
import { Drawer } from "@heroui/react";
import { BookingActionsHost } from "@/components/reservations/BookingActionsHost";
import { useBookingActions } from "@/hooks/useBookingActions";
import { PHONE_QUERY, useMedia } from "@/hooks/useMedia";
import { useTables } from "@/hooks/useStaffCalls";
import { cn } from "@/lib/utils/cn";
import { BookingsDrawerRow } from "./BookingsDrawerRow";

interface BookingsDrawerProps {
  /** Today's warned rows, most urgent first. */
  warned: Reservation[];
  /** All of today's rows, for the edit dialog's busy-table hint. */
  today: Reservation[];
  now: number;
  onClose: () => void;
}

// bk ·4 (pos390 ·3 as a bottom sheet): the warned rows with the same action group as the list.
export function BookingsDrawer({ warned, today, now, onClose }: Readonly<BookingsDrawerProps>) {
  const phone = useMedia(PHONE_QUERY);
  const actions = useBookingActions();
  const tables = useTables().data?.items ?? [];

  return (
    <>
      <Drawer.Backdrop isOpen onOpenChange={(next) => { if (!next) onClose(); }}>
        <Drawer.Content placement={phone ? "bottom" : "right"}>
          <Drawer.Dialog className={cn(!phone && "w-120 max-w-full")}>
            <Drawer.Header className="flex flex-col gap-1">
              <Drawer.Heading>{`การจองต้องดู · ${warned.length}`}</Drawer.Heading>
              <p className="text-small text-text-muted">เรียงตามความเร่ง · เสียงเตือน 1 ครั้งต่อการเปลี่ยนสถานะ (แบบเดียวกับกระดิ่งเรียกพนักงาน)</p>
            </Drawer.Header>
            <Drawer.Body className="flex flex-col gap-2 p-1">
              {warned.map((row) => (
                <BookingsDrawerRow key={row.id} row={row} now={now} tables={tables} actions={actions} />
              ))}
            </Drawer.Body>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
      <BookingActionsHost actions={actions} now={now} tables={tables} rows={today} />
    </>
  );
}
