"use client";

import { useQuery } from "@tanstack/react-query";
import { getEventCategories } from "@/lib/api/events";

export const CATEGORIES_KEY = ["events", "categories"] as const;

export function useEventCategories() {
  return useQuery({ queryKey: CATEGORIES_KEY, queryFn: getEventCategories, retry: false });
}
