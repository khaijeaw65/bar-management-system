"use client";

import { useQuery } from "@tanstack/react-query";
import { getInventoryItems } from "@/lib/api/inventory";

/** One list read (P-4); the editor takes its item from the same query (P-8). */
export function useStockItems() {
  return useQuery({ queryKey: ["inventory", "items"], queryFn: getInventoryItems, retry: false });
}
