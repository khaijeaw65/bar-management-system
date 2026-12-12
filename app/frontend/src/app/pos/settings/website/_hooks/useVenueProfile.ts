"use client";

import { useQuery } from "@tanstack/react-query";
import { getVenueProfile } from "@/lib/api/venue-profile";

export const VENUE_PROFILE_KEY = ["venue", "profile"] as const;

export function useVenueProfile() {
  return useQuery({ queryKey: VENUE_PROFILE_KEY, queryFn: getVenueProfile, retry: false });
}
