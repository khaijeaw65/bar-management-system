"use client";

import { useQuery } from "@tanstack/react-query";
import { getSuppliers } from "@/lib/api/purchasing";

/** P-2 key ["purchasing","suppliers"]: active suppliers by name — the list, the PO picker and the cash-buy ร้าน. */
export function useSuppliers() {
  return useQuery({ queryKey: ["purchasing", "suppliers"], queryFn: getSuppliers, retry: false });
}
