"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useVenueSettings } from "@/hooks/useVenueSettings";
import { getShifts } from "@/lib/api/shifts";
import { businessToday } from "@/lib/utils/business-date";
import { applyFilter, closedOnly, DEFAULT_RANGE, filterCounts, rangeDates, type HistoryFilter, type HistoryRange } from "../_lib/history";

export const SHIFT_LIST_KEY = ["shift", "list"] as const;

/** P-3: one GET /shifts per range (key ["shift","list",from,to]); chips and counts on the client; a new range resets the chip. */
export function useShiftHistory() {
  const [range, setRange] = useState<HistoryRange>(DEFAULT_RANGE);
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const venue = useVenueSettings();
  const dates = venue.data ? rangeDates(businessToday(new Date(), venue.data.businessDayCutoff), range) : null;
  const list = useQuery({
    queryKey: [...SHIFT_LIST_KEY, dates?.from, dates?.to],
    queryFn: () => (dates ? getShifts(dates.from, dates.to) : Promise.reject(new Error("no venue cut-off yet"))),
    enabled: dates !== null,
    retry: false,
  });
  const closed = list.data ? closedOnly(list.data.items) : [];

  return {
    range,
    filter,
    counts: filterCounts(closed),
    rows: applyFilter(closed, filter),
    isPending: venue.isPending || list.isPending,
    isError: venue.isError || list.isError,
    retry: () => void (venue.isError ? venue.refetch() : list.refetch()),
    changeRange: (next: HistoryRange) => {
      setRange(next);
      setFilter("all");
    },
    changeFilter: setFilter,
  };
}
