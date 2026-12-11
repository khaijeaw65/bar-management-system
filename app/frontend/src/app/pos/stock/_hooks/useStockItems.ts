"use client";

import { useQuery } from "@tanstack/react-query";
import { getInventoryItems } from "@/lib/api/inventory";
import { usePermissions } from "@/lib/permissions/usePermissions";

/**
 * One list read (P-4); the editor takes its item from the same query (P-8).
 * BRIEF-102 P-8: the key carries the cost bit, so a list read without cost never feeds a manager screen.
 */
export function useStockItems() {
  const { can } = usePermissions();
  const cost = can("inventory:manage");
  return useQuery({ queryKey: ["inventory", "items", { cost }], queryFn: getInventoryItems, retry: false });
}
