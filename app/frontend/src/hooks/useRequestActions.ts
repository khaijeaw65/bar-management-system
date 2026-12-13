"use client";

import type { ConfirmSeatRequest, ConfirmWholeBar, Reservation } from "@bar/contracts";
import { toast } from "@heroui/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { confirmReservation, confirmWholeBar, declineReservation, RESERVATIONS_KEY } from "@/lib/api/reservations";
import { bangkokDate, requestRefusal, wholeBarRefusal, type Refusal } from "@/lib/reservations/confirm";
import { dayTitle } from "@/lib/reservations/day";
import { formatInstantClock } from "@/lib/utils/business-date";

// BRIEF-129 P-7: confirm / decline / whole-bar confirm and how each one ends. Every outcome invalidates
// RESERVATIONS_KEY, so the list, the night query and the warnings refetch together.
export function useRequestActions(onFinished: () => void) {
  const client = useQueryClient();
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const refetch = () => void client.invalidateQueries({ queryKey: RESERVATIONS_KEY });

  const refused = (next: Refusal) => {
    setRefusal(next);
    // Answered elsewhere, or a booking the night query has not seen yet: the server is the truth.
    if (next.kind === "taken" || next.kind === "overlaps") refetch();
  };
  const finished = (title: string, description?: string) => {
    toast.success(title, description ? { description } : undefined);
    refetch();
    onFinished();
  };

  const confirm = useMutation({
    mutationFn: ({ row, body }: { row: Reservation; body: ConfirmSeatRequest }) => confirmReservation(row.id, body),
    onMutate: () => setRefusal(null),
    onSuccess: (_saved, { row }) => finished(`ยืนยันแล้ว · ${row.guestName} ${formatInstantClock(row.startsAt)}`),
    onError: (error, { row }) => refused(requestRefusal(error, row)),
  });
  const decline = useMutation({
    mutationFn: (row: Reservation) => declineReservation(row.id),
    onMutate: () => setRefusal(null),
    onSuccess: (_saved, row) => finished(`ปฏิเสธคำขอแล้ว · ${row.guestName}`, "แจ้งลูกค้าทางโทรศัพท์ / แชท"),
    onError: (error, row) => refused(requestRefusal(error, row)),
  });
  const wholeBar = useMutation({
    mutationFn: ({ row, body }: { row: Reservation; body: ConfirmWholeBar }) => confirmWholeBar(row.id, body),
    onMutate: () => setRefusal(null),
    onSuccess: (_saved, { row }) => finished(`ยืนยันเหมาร้านแล้ว · ${dayTitle(bangkokDate(row.startsAt))} ${row.guestName}`),
    onError: (error) => refused(wholeBarRefusal(error)),
  });

  return {
    refusal,
    /** No Idempotency-Key on these routes: one request in flight at a time (P-3, P-6). */
    busy: confirm.isPending || decline.isPending || wholeBar.isPending,
    /** Answered on another device: both actions stay off (P-7). */
    taken: refusal?.kind === "taken",
    confirm: (row: Reservation, body: ConfirmSeatRequest) => confirm.mutate({ row, body }),
    decline: (row: Reservation) => decline.mutate(row),
    confirmWholeBar: (row: Reservation, body: ConfirmWholeBar) => wholeBar.mutate({ row, body }),
  };
}

export type RequestActions = ReturnType<typeof useRequestActions>;
