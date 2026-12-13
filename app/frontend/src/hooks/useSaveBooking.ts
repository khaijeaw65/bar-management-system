"use client";

import type { Reservation, ReservationSeatsWrite } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isPermissionDenied } from "@/lib/api/errors";
import { createReservation, RESERVATIONS_KEY, updateReservation } from "@/lib/api/reservations";
import { formatInstantClock } from "@/lib/utils/business-date";

export interface SaveBookingRequest {
  /** The booking being edited, or null for a new one. */
  id: string | null;
  body: ReservationSeatsWrite;
  idempotencyKey: string;
}

const send = ({ id, body, idempotencyKey }: SaveBookingRequest): Promise<Reservation> =>
  id === null ? createReservation(body, idempotencyKey) : updateReservation(id, body);

// AC 6, 8: a new booking or the whole form of an edited one; P-10: a 403 is toasted by the app already.
// BRIEF-129 P-6: `onDone` runs on success only, after the dialog closed (the whole-bar dialog records the move).
export function useSaveBooking(onClose: () => void, onRefused: (error: unknown) => void, onDone?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: (saved, request) => {
      void client.invalidateQueries({ queryKey: RESERVATIONS_KEY });
      toast.success(request.id === null ? `จองแล้ว · ${saved.guestName} ${formatInstantClock(saved.startsAt)}` : "บันทึกแล้ว");
      onClose();
      onDone?.();
    },
    onError: (error) => {
      if (!isPermissionDenied(error)) onRefused(error);
    },
  });
}
