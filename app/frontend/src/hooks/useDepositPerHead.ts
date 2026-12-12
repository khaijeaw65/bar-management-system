"use client";

import { useQuery } from "@tanstack/react-query";
import { VENUE_KEY } from "@/hooks/useVenueEvents";
import { getVenue } from "@/lib/api/venue";

/**
 * BRIEF-129 P-1 / DR-063: the venue's deposit per head from the venue query the bookings list already loads (same key
 * and staleness as useReservations). Rows exist only once that query has answered, so null here means "not set".
 */
export function useDepositPerHead(): string | null {
  const venue = useQuery({ queryKey: VENUE_KEY, queryFn: getVenue, staleTime: 60_000, retry: false });
  return venue.data ? venue.data.depositPerHead : null;
}
