"use client";

import { InvTxTypeSchema, UuidSchema, type InvTxType } from "@bar/contracts";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import { getStockTransactions } from "@/lib/api/inventory";

export interface HistoryFilter {
  itemId: string | null;
  type: InvTxType | null;
}

function filterHref(filter: HistoryFilter): Route {
  const params = new URLSearchParams();
  if (filter.itemId) params.set("itemId", filter.itemId);
  if (filter.type) params.set("type", filter.type);
  const search = params.toString();
  return `/pos/stock/history${search ? `?${search}` : ""}` as Route;
}

// P-9: the filters live in the URL (?itemId&type); a value the contract would refuse is read as no filter.
export function useHistoryFilter() {
  const params = useSearchParams();
  const router = useRouter();
  const itemId = UuidSchema.safeParse(params.get("itemId"));
  const type = InvTxTypeSchema.safeParse(params.get("type"));
  const filter: HistoryFilter = { itemId: itemId.success ? itemId.data : null, type: type.success ? type.data : null };
  return { filter, change: (next: HistoryFilter) => router.replace(filterHref(next)) };
}

/** P-9: 50 a page, newest first; โหลดเพิ่ม passes the last nextCursor back. */
export function useHistory(filter: HistoryFilter) {
  return useInfiniteQuery({
    queryKey: ["inventory", "transactions", filter],
    queryFn: ({ pageParam }) =>
      getStockTransactions({ itemId: filter.itemId ?? undefined, type: filter.type ?? undefined, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    // TanStack ends the list on undefined; the API ends it on null.
    getNextPageParam: (last) => (last.nextCursor === null ? undefined : last.nextCursor),
    retry: false,
  });
}
