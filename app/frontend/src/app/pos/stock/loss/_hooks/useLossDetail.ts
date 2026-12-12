"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { ApiError } from "@/lib/api/errors";
import { getItemLoss, getStockLoss } from "@/lib/api/inventory";
import { lossDetailView } from "../_lib/loss-detail";
import { endsToday, lossQuery, periodRange, periodSearch, readPeriod } from "../_lib/loss-period";
import { useLossBasics } from "./useLossBasics";

/** P-5: the detail, the list row (for its ฿ and shared cache) and the stock row, for the period in the URL. */
export function useLossDetail(id: string) {
  const basics = useLossBasics();
  const period = readPeriod(useSearchParams());
  const today = basics.today;
  const query = today ? lossQuery(period, today, false) : null;
  const detail = useQuery({
    queryKey: ["inventory", "loss", id, query],
    queryFn: () => getItemLoss(id, query ?? {}),
    enabled: query !== null,
    retry: false,
  });
  const list = useQuery({
    queryKey: ["inventory", "loss", query],
    queryFn: () => getStockLoss(query ?? {}),
    enabled: query !== null,
    retry: false,
  });
  const stock = basics.stockById.get(id);
  const view =
    detail.data && list.data && today && basics.threshold
      ? lossDetailView({
          detail: detail.data,
          row: list.data.items.find((row) => row.inventoryItemId === id),
          stock,
          range: periodRange(period, today),
          showOpenNow: endsToday(period),
          threshold: basics.threshold,
        })
      : null;

  return {
    search: periodSearch(period),
    detail,
    stock,
    view,
    notFound: detail.error instanceof ApiError && detail.error.status === 404,
    isPending: basics.isPending || detail.isPending || list.isPending,
    isError: basics.isError || detail.isError || list.isError,
    retry: () => {
      basics.retry();
      void detail.refetch();
      void list.refetch();
    },
  };
}
