"use client";

import { PurchaseOrderStatusSchema, type PurchaseOrderStatus } from "@bar/contracts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { getPurchaseOrders } from "@/lib/api/purchasing";

function useOrderPages(status: PurchaseOrderStatus | null) {
  return useInfiniteQuery({
    queryKey: ["purchasing", "orders", { status }],
    queryFn: ({ pageParam }) => getPurchaseOrders({ status: status ?? undefined, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  });
}

/** P-4: the chip lives in the URL (?status=); counts come from the unfiltered first page, so a filter never moves them. */
export function useOrderList() {
  const router = useRouter();
  const parsed = PurchaseOrderStatusSchema.safeParse(useSearchParams().get("status"));
  const status = parsed.success ? parsed.data : null;
  const all = useOrderPages(null);
  const rows = useOrderPages(status);

  return {
    status,
    counts: all.data?.pages[0]?.counts ?? null,
    rows: rows.data?.pages.flatMap((page) => page.items) ?? null,
    isPending: rows.isPending,
    isError: rows.isError || all.isError,
    hasMore: rows.hasNextPage,
    loadingMore: rows.isFetchingNextPage,
    loadMore: () => void rows.fetchNextPage(),
    retry: () => {
      void all.refetch();
      void rows.refetch();
    },
    choose: (next: PurchaseOrderStatus | null) =>
      router.replace(next ? `/pos/stock/purchasing/orders?status=${next}` : "/pos/stock/purchasing/orders"),
  };
}
