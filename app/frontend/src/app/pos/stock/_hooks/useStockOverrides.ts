"use client";

import { useQuery } from "@tanstack/react-query";
import { getStockOverrides } from "@/lib/api/inventory";

export const OVERRIDES_KEY = ["inventory", "overrides"] as const;

/** BRIEF-108 P-3 / P-4: one list read, shared by the ยังมีของ screen and the sub-tab count. */
export function useStockOverrides() {
  return useQuery({ queryKey: OVERRIDES_KEY, queryFn: getStockOverrides, retry: false });
}
