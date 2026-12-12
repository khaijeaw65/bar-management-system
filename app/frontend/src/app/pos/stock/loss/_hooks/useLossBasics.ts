"use client";

import type { StockListItem } from "@bar/contracts";
import { useQuery } from "@tanstack/react-query";
import { VENUE_KEY } from "@/hooks/useVenueEvents";
import { getVenue } from "@/lib/api/venue";
import { businessToday } from "@/lib/utils/business-date";
import { wholePct } from "../../_lib/open-copy";
import { useStockItems } from "../../_hooks/useStockItems";

/** What every loss screen reads besides the loss itself: today's business date, the threshold, the stock list (P-3, P-4). */
export function useLossBasics() {
  const venue = useQuery({ queryKey: VENUE_KEY, queryFn: getVenue, staleTime: 60_000, retry: false });
  const stock = useStockItems();
  const stockById = new Map<string, StockListItem>((stock.data ?? []).map((item) => [item.id, item]));

  return {
    today: venue.data ? businessToday(new Date(), venue.data.businessDayCutoff) : null,
    threshold: venue.data ? wholePct(venue.data.lossThresholdPct) : null,
    stockById,
    isPending: venue.isPending || stock.isPending,
    isError: venue.isError || stock.isError,
    retry: () => {
      if (venue.isError) void venue.refetch();
      if (stock.isError) void stock.refetch();
    },
  };
}
