"use client";

import { useQuery } from "@tanstack/react-query";
import { getExpenses, getRecurringExpenses } from "@/lib/api/finance";

/** What deleting a category touches (AC 9): its manual expenses of every month and its open templates. */
export function useCategoryImpact(categoryId: string) {
  const expenses = useQuery({ queryKey: ["finance", "impact", categoryId, "expenses"], queryFn: () => getExpenses({ categoryId }), retry: false });
  const templates = useQuery({
    queryKey: ["finance", "impact", categoryId, "templates"],
    queryFn: () => getRecurringExpenses({ categoryId, active: "true" }),
    retry: false,
  });
  return { expenses, templates };
}
