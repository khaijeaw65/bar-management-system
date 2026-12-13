"use client";

import type { Reservation, ReservationExtend, ReservationPaymentKind } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError, isPermissionDenied } from "@/lib/api/errors";
import { arriveReservation, cancelReservation, cancelWholeBar, extendReservation, RESERVATIONS_KEY } from "@/lib/api/reservations";
import { failureOf } from "@/lib/reservations/failure";
import { TABLES_KEY } from "@/lib/api/tables";
import { formatInstantClock } from "@/lib/utils/business-date";

export interface ArriveSeat {
  id: string;
  label: string;
}

/** BRIEF-129 P-6: a W4 dialog opened from the whole-bar dialog's overlap list, shown in its place. */
export type InnerAction = { kind: "cancel"; row: Reservation } | { kind: "edit"; row: Reservation };

export type OpenAction =
  | { kind: "edit"; row: Reservation }
  | { kind: "cancel"; row: Reservation }
  | { kind: "arrive"; row: Reservation; seats: ArriveSeat[]; seatId: string; error: string | null }
  | { kind: "confirm"; row: Reservation }
  | { kind: "wholeBar"; row: Reservation; inner: InnerAction | null }
  // BRIEF-136: the deposit / fee sheet (P-3) and a cancelled booking's refund / forfeit dialog (P-8).
  | { kind: "payment"; row: Reservation; pay: ReservationPaymentKind }
  | { kind: "resolve"; row: Reservation; pay: ReservationPaymentKind };

const isCode = (error: unknown, code: string) => error instanceof ApiError && error.code === code;

// P-5, P-6: the row actions and the one dialog they may open; the bookings page and the warnings drawer each own one.
export function useBookingActions() {
  const client = useQueryClient();
  const [open, setOpen] = useState<OpenAction | null>(null);
  /** Closes the dialog on screen; a cancel / edit opened from the whole-bar dialog returns to it (P-6). */
  const close = () => setOpen((current) => (current?.kind === "wholeBar" && current.inner ? { ...current, inner: null } : null));
  const closeAll = () => setOpen(null);
  const refetch = () => void client.invalidateQueries({ queryKey: RESERVATIONS_KEY });

  /** P-10 / P-6: 403 is toasted by the app; a row changed elsewhere refetches; anything else shows its message. */
  const refused = (error: unknown) => {
    if (isPermissionDenied(error)) return;
    if (isCode(error, "RESERVATION_NOT_OPEN")) {
      toast.danger("การจองนี้เปลี่ยนสถานะแล้ว");
      refetch();
      return close();
    }
    toast.danger(failureOf(error).title);
  };

  const arrive = useMutation({
    mutationFn: ({ row, seat }: { row: Reservation; seat: ArriveSeat; seats: ArriveSeat[] }) => arriveReservation(row.id, seat.id),
    onSuccess: (_result, { row, seat }) => {
      toast.success(`เปิด ${seat.label} · ${row.guestName} ${row.headcount} คน`);
      refetch();
      void client.invalidateQueries({ queryKey: TABLES_KEY });
      close();
    },
    onError: (error, { row, seat, seats }) => {
      if (!isCode(error, "SEAT_IN_USE")) return refused(error);
      setOpen({ kind: "arrive", row, seats, seatId: seat.id, error: `${seat.label} มีลูกค้าอยู่ — เลือกโต๊ะอื่น` });
    },
  });

  const extend = useMutation({
    mutationFn: ({ row, minutes }: { row: Reservation; minutes: ReservationExtend["minutes"] }) => extendReservation(row.id, minutes),
    onSuccess: (saved) => {
      // Extend always sets a release time (reservation.service extend), so the reply carries one.
      if (saved.releaseAt !== null) toast.success(`ขยายเวลาแล้ว · ปล่อย ${formatInstantClock(saved.releaseAt)}`);
      refetch();
    },
    onError: refused,
  });

  const cancel = useMutation({
    // BRIEF-136 P-11: a booked whole bar goes through the owner route (its private event is cancelled with it).
    mutationFn: (row: Reservation) => (row.scope === "whole_bar" ? cancelWholeBar(row.id) : cancelReservation(row.id)),
    onSuccess: (_saved, row) => {
      toast.success(row.scope === "whole_bar" ? `ยกเลิกเหมาร้านแล้ว · ${row.guestName}` : "ยกเลิกการจองแล้ว");
      refetch();
      close();
    },
    onError: refused,
  });

  /** One seat → open it at once; several (or a whole bar) → the chooser, first preselected. */
  const startArrive = (row: Reservation, seats: ArriveSeat[]) => {
    const [first] = seats;
    if (!first) return;
    if (seats.length === 1) return arrive.mutate({ row, seat: first, seats });
    setOpen({ kind: "arrive", row, seats, seatId: first.id, error: null });
  };

  return {
    open,
    close,
    closeAll,
    busy: arrive.isPending || extend.isPending || cancel.isPending,
    startArrive,
    chooseSeat: (seatId: string) => setOpen((current) => (current?.kind === "arrive" ? { ...current, seatId, error: null } : current)),
    confirmArrive: (row: Reservation, seat: ArriveSeat, seats: ArriveSeat[]) => arrive.mutate({ row, seat, seats }),
    extend: (row: Reservation, minutes: ReservationExtend["minutes"]) => extend.mutate({ row, minutes }),
    startEdit: (row: Reservation) => setOpen({ kind: "edit", row }),
    startCancel: (row: Reservation) => setOpen({ kind: "cancel", row }),
    /** `onDone` runs only when the cancel succeeds (P-6: the whole-bar dialog records it). */
    confirmCancel: (row: Reservation, onDone?: () => void) => cancel.mutate(row, { onSuccess: onDone }),
    startConfirm: (row: Reservation) => setOpen({ kind: "confirm", row }),
    startWholeBar: (row: Reservation) => setOpen({ kind: "wholeBar", row, inner: null }),
    startPayment: (row: Reservation, pay: ReservationPaymentKind) => setOpen({ kind: "payment", row, pay }),
    startResolve: (row: Reservation, pay: ReservationPaymentKind) => setOpen({ kind: "resolve", row, pay }),
    openInner: (inner: InnerAction) => setOpen((current) => (current?.kind === "wholeBar" ? { ...current, inner } : current)),
  };
}

export type BookingActions = ReturnType<typeof useBookingActions>;
