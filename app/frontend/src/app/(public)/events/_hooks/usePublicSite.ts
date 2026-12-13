"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import { getPublicEvents, getPublicVenue, getWholeBarAvailability } from "@/lib/api/public";
import { addMonths } from "../_lib/bangkok";

// P-1: browser-rendered reads, no retries (a failure shows at once). Fresh for 60 s like the API's Cache-Control,
// so moving between months reads each month once.
const FRESH_MS = 60_000;

export function usePublicVenue() {
  return useQuery({ queryKey: ["public", "venue"], queryFn: getPublicVenue, retry: false, staleTime: FRESH_MS });
}

export function usePublicEvents() {
  return useQuery({ queryKey: ["public", "events"], queryFn: getPublicEvents, retry: false, staleTime: FRESH_MS });
}

const monthQuery = (month: string) => ({
  queryKey: ["public", "whole-bar", month],
  queryFn: () => getWholeBarAvailability(month),
  retry: false,
  staleTime: FRESH_MS,
});

export function useWholeBarMonth(month: string) {
  return useQuery(monthQuery(month));
}

/** P-3: whole-bar nights of this month and next (when next is still bookable); a failed month adds none. */
export function usePrivateNights(today: string, horizonMonths: number): string[] {
  const thisMonth = today.slice(0, 7);
  const months = horizonMonths > 0 ? [thisMonth, addMonths(thisMonth, 1)] : [thisMonth];
  return useQueries({
    queries: months.map(monthQuery),
    combine: (results) => results.flatMap((result) => result.data?.closedDates ?? []),
  });
}
