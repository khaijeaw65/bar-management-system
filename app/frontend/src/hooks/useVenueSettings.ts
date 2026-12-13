"use client";

import { useQuery } from "@tanstack/react-query";
import { VENUE_KEY } from "@/hooks/useVenueEvents";
import { getVenue } from "@/lib/api/venue";

/** The venue settings query the bookings list already loads (same key and staleness as useReservations). */
export function useVenueSettings() {
  return useQuery({ queryKey: VENUE_KEY, queryFn: getVenue, staleTime: 60_000, retry: false });
}
