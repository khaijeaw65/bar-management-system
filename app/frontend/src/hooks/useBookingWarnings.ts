"use client";

import { toast } from "@heroui/react";
import { useEffect, useRef } from "react";
import { changedRows, warningMap, warningOf, warningTitle, type WarningMap } from "@/lib/reservations/warning";
import { playChime } from "@/lib/sound/chime";
import { useTodayBookings } from "./useTodayBookings";

/**
 * P-8: on every POS page, each tick that brings changes (a row entering soon or late, or soon → late) shows one Toast
 * for the most urgent + "+n", replacing the previous booking Toast, and plays one bell — chime.ts skips it when muted
 * or before a gesture. The first evaluation after load counts rows already warned. A list error stops warnings.
 */
export function useBookingWarnings(): void {
  const { allowed, now, list } = useTodayBookings();
  const previous = useRef<WarningMap>(new Map());
  const shown = useRef<string | null>(null);
  const rows = allowed && !list.isError ? list.data : undefined;

  useEffect(() => {
    if (!rows) return;
    const changed = changedRows(rows, previous.current, now);
    previous.current = warningMap(rows, now);
    const [top] = changed;
    const warning = top ? warningOf(top, now) : null;
    if (!top || !warning) return;
    if (shown.current !== null) toast.close(shown.current);
    const options = changed.length > 1 ? { description: `+${changed.length - 1} การจองต้องดู` } : undefined;
    const id = warning === "late" ? toast.danger(warningTitle(top, warning), options) : toast.warning(warningTitle(top, warning), options);
    shown.current = String(id);
    playChime("bell");
  }, [rows, now]);
}
