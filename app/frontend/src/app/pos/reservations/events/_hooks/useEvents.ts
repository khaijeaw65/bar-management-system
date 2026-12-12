"use client";

import { useQuery } from "@tanstack/react-query";
import { getEvents } from "@/lib/api/events";

export const EVENTS_KEY = ["events", "list"] as const;

// P-2: one unfiltered read; the chips filter it on the page.
export function useEvents() {
  return useQuery({ queryKey: EVENTS_KEY, queryFn: getEvents, retry: false });
}
