"use client";

import type { Receipt } from "@bar/contracts";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getReceipts, type ReceiptQuery } from "@/lib/api/purchasing";
import { bangkokToday } from "../../_lib/dates";

export type ReceiptFilter = "all" | "unpaid" | "overdue" | "paid";

const PAID: Record<Exclude<ReceiptFilter, "overdue">, ReceiptQuery["paid"]> = { all: undefined, unpaid: "false", paid: "true" };

function useReceiptPages(filter: Exclude<ReceiptFilter, "overdue">, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ["purchasing", "receipts", { filter }],
    queryFn: ({ pageParam }) => getReceipts({ paid: PAID[filter], cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled,
    retry: false,
  });
}

/** P-11: there is no overdue query — read every unpaid page (100 at a time), keep the rows due before today. */
async function overdueReceipts(today: string): Promise<Receipt[]> {
  const rows: Receipt[] = [];
  let cursor: string | undefined;
  do {
    const page = await getReceipts({ paid: "false", limit: 100, cursor });
    rows.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor !== undefined);
  return rows.filter((row) => row.dueDate !== null && row.dueDate < today);
}

/** P-11: chips ทั้งหมด · ค้างจ่าย · เลยกำหนด · จ่ายแล้ว; counts from the unfiltered first page. */
export function useReceiptList() {
  const [filter, setFilter] = useState<ReceiptFilter>("all");
  const today = bangkokToday();
  const all = useReceiptPages("all", true);
  const paged = useReceiptPages(filter === "overdue" ? "all" : filter, filter !== "overdue");
  const overdue = useQuery({
    queryKey: ["purchasing", "receipts", { filter: "overdue", today }],
    queryFn: () => overdueReceipts(today),
    enabled: filter === "overdue",
    retry: false,
  });
  const rows = filter === "overdue" ? overdue.data : paged.data?.pages.flatMap((page) => page.items);
  const active = filter === "overdue" ? overdue : paged;

  return {
    filter,
    choose: setFilter,
    today,
    counts: all.data?.pages[0]?.counts ?? null,
    rows: rows ?? null,
    isPending: active.isPending,
    isError: active.isError || all.isError,
    hasMore: filter !== "overdue" && paged.hasNextPage,
    loadingMore: paged.isFetchingNextPage,
    loadMore: () => void paged.fetchNextPage(),
    retry: () => {
      void all.refetch();
      void active.refetch();
    },
  };
}
