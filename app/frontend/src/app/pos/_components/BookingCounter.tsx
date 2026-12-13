"use client";

import { Button } from "@heroui/react";
import { BellRing } from "lucide-react";
import { useState } from "react";
import { useTodayBookings } from "@/hooks/useTodayBookings";
import { warnedRows } from "@/lib/reservations/warning";
import { BookingsDrawer } from "./BookingsDrawer";

// P-7: "การจอง n" in the top bar, hidden at 0 and without reservation:write; below 640 px the bell + n only.
export function BookingCounter() {
  const { allowed, now, list } = useTodayBookings();
  const [open, setOpen] = useState(false);
  const warned = allowed && list.data ? warnedRows(list.data, now) : [];
  if (warned.length === 0 && !open) return null;

  return (
    <>
      {warned.length > 0 ? (
        <Button size="sm" variant="secondary" aria-label={`การจองต้องดู ${warned.length}`} onPress={() => setOpen(true)} className="text-warning-fg">
          <BellRing aria-hidden size={16} />
          <span className="hidden sm:inline">การจอง</span>
          <span className="tabular-nums">{warned.length}</span>
        </Button>
      ) : null}
      {open ? <BookingsDrawer warned={warned} today={list.data ?? []} now={now} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
