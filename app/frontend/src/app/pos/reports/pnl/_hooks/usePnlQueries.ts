"use client";

import { skipToken, useQuery } from "@tanstack/react-query";
import { getPnl, getPnlItems } from "@/lib/api/finance";
import type { PeriodChoice } from "../_lib/period";
import { FINANCE_KEY } from "./useFinanceQueries";

// Under the finance key, so an expense write refetches the P&L too. Each has its own ลองอีกครั้ง: no silent retries.
export function usePnl(choice: PeriodChoice | null) {
  return useQuery({
    queryKey: [...FINANCE_KEY, "pnl", choice?.period, choice?.date],
    queryFn: choice ? () => getPnl(choice) : skipToken,
    retry: false,
  });
}

export function usePnlItems(choice: PeriodChoice | null) {
  return useQuery({
    queryKey: [...FINANCE_KEY, "pnl-items", choice?.period, choice?.date],
    queryFn: choice ? () => getPnlItems(choice) : skipToken,
    retry: false,
  });
}
