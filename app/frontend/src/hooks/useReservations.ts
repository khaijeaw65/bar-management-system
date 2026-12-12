"use client";

import { skipToken, useQuery } from "@tanstack/react-query";
import { VENUE_KEY } from "@/hooks/useVenueEvents";
import { getReservations, RESERVATIONS_KEY } from "@/lib/api/reservations";
import { getVenue } from "@/lib/api/venue";
import { rangeBounds, type BookingRange } from "@/lib/reservations/range";

const REFETCH_MS = 60_000;

/**
 * P-2: one query per business-day range, key ["reservations", from, to]; other devices' changes arrive every
 * minute and on window focus. The warnings hook reads วันนี้ with the same key, so the page and the shell share it.
 */
export function useReservations(range: BookingRange, now: number, enabled = true) {
  const venue = useQuery({ queryKey: VENUE_KEY, queryFn: getVenue, staleTime: 60_000, retry: false, enabled });
  const bounds = venue.data ? rangeBounds(range, new Date(now), venue.data.businessDayCutoff) : null;
  const list = useQuery({
    queryKey: [...RESERVATIONS_KEY, bounds?.from ?? "", bounds?.to ?? ""],
    queryFn: bounds && enabled ? () => getReservations(bounds.from, bounds.to) : skipToken,
    refetchInterval: REFETCH_MS,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
    retry: false,
  });
  return { venue, bounds, list };
}
