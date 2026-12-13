"use client";

import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { VENUE_KEY } from "@/hooks/useVenueEvents";
import { getVenue } from "@/lib/api/venue";
import { businessToday } from "@/lib/utils/business-date";
import { isMonth } from "../_lib/months";

export interface FinanceMonth {
  /** Today's business date, or null until the venue (its day cutoff) loads. */
  today: string | null;
  current: string | null;
  /** The month the pages share (P-2): `?month=`, else the current month. */
  month: string | null;
  /** Only an explicit `?month=` — what the sub-nav links carry. */
  chosen: string | null;
  setMonth: (month: string) => void;
}

export function useFinanceMonth(): FinanceMonth {
  const venue = useQuery({ queryKey: VENUE_KEY, queryFn: getVenue, staleTime: 60_000 });
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const today = venue.data ? businessToday(new Date(), venue.data.businessDayCutoff) : null;
  const current = today === null ? null : today.slice(0, 7);
  const asked = params.get("month");
  const chosen = asked !== null && isMonth(asked) ? asked : null;

  return {
    today,
    current,
    month: chosen ?? current,
    chosen,
    setMonth: (month) => router.replace(`${pathname}?month=${month}` as Route),
  };
}
