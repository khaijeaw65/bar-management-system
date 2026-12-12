"use client";

import { useQuery } from "@tanstack/react-query";
import { findPurchaseOrder } from "@/lib/api/purchasing";

/** P-2 key ["purchasing","orders",id]; no GET by id exists, so findPurchaseOrder pages the list. */
export function usePurchaseOrder(id: string | null) {
  return useQuery({
    queryKey: ["purchasing", "orders", id],
    queryFn: () => (id === null ? null : findPurchaseOrder(id)),
    enabled: id !== null,
    retry: false,
  });
}
