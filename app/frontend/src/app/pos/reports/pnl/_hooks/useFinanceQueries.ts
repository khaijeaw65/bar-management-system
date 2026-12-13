"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getExpenseCategories, getExpenses, getRecurringExpenses } from "@/lib/api/finance";

// One key family for every finance read, so any write refetches all of them (FE-22).
export const FINANCE_KEY = ["finance"] as const;
const CATEGORIES_KEY = ["finance", "categories"] as const;
const RECURRING_KEY = ["finance", "recurring"] as const;

export function useRefreshFinance() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: FINANCE_KEY });
}

export function useExpenseCategories() {
  return useQuery({ queryKey: CATEGORIES_KEY, queryFn: getExpenseCategories, retry: false });
}

export function useRecurringExpenses() {
  return useQuery({ queryKey: RECURRING_KEY, queryFn: () => getRecurringExpenses(), retry: false });
}

/** The month's rows; its error state has its own ลองอีกครั้ง, so no silent retries (expenses·10). */
export function useMonthExpenses(month: string | null) {
  return useQuery({
    queryKey: ["finance", "expenses", month],
    queryFn: () => getExpenses({ month: month ?? undefined }),
    enabled: month !== null,
    retry: false,
  });
}
