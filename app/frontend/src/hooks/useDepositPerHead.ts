"use client";

import { useVenueSettings } from "@/hooks/useVenueSettings";

/**
 * BRIEF-129 P-1 / DR-063: the venue's deposit per head, from the venue query. Rows exist only once that query has
 * answered (the list's range needs its cut-off), so null here means "not set".
 */
export function useDepositPerHead(): string | null {
  const venue = useVenueSettings().data;
  return venue ? venue.depositPerHead : null;
}
