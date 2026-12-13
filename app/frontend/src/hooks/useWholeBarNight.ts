"use client";

import type { Reservation } from "@bar/contracts";
import { useQuery } from "@tanstack/react-query";
import { getReservations, RESERVATIONS_KEY } from "@/lib/api/reservations";
import { nightOverlaps, nightRange } from "@/lib/reservations/confirm";

/**
 * BRIEF-129 P-5: the whole bar's night, read on open — [start − 12 h, end + 1 min). The key shares RESERVATIONS_KEY,
 * so every booking change (cancel, move, confirm) refetches it with the list.
 */
export function useWholeBarNight(row: Reservation) {
  const { from, to } = nightRange(row);
  const night = useQuery({ queryKey: [...RESERVATIONS_KEY, from, to], queryFn: () => getReservations(from, to), retry: false });
  return {
    /** undefined until the night has loaded. */
    rows: night.data,
    overlaps: night.data ? nightOverlaps(row, night.data) : [],
    loading: night.isPending,
  };
}
