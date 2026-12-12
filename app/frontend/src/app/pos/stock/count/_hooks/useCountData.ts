"use client";

import { useQuery } from "@tanstack/react-query";
import { VENUE_KEY } from "@/hooks/useVenueEvents";
import { getCurrentCount } from "@/lib/api/inventory";
import { getVenue } from "@/lib/api/venue";
import { businessToday } from "@/lib/utils/business-date";
import { useStockItems } from "../../_hooks/useStockItems";

export const CURRENT_COUNT_KEY = ["inventory", "counts", "current"] as const;

/** P-6: the current count, the stock list (rows, containers) and today's business date for the header. */
export function useCountData() {
  const current = useQuery({ queryKey: CURRENT_COUNT_KEY, queryFn: getCurrentCount, retry: false });
  const stock = useStockItems();
  const venue = useQuery({ queryKey: VENUE_KEY, queryFn: getVenue, staleTime: 60_000, retry: false });

  return {
    current,
    stock,
    today: venue.data ? businessToday(new Date(), venue.data.businessDayCutoff) : null,
    isPending: current.isPending || stock.isPending || venue.isPending,
    isError: current.isError || stock.isError || venue.isError,
    retry: () => {
      if (current.isError) void current.refetch();
      if (stock.isError) void stock.refetch();
      if (venue.isError) void venue.refetch();
    },
  };
}
