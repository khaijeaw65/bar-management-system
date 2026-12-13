"use client";

import type { ExpenseWrite } from "@bar/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createExpense, deleteExpense, getExpenseCategories, getExpenses, updateExpense } from "@/lib/api/finance";

export const FINANCE_KEY = ["finance"] as const;
export const EXPENSE_CATEGORIES_KEY = ["finance", "categories"] as const;
export const monthExpensesKey = (month: string | null) => ["finance", "expenses", month] as const;

/** The month's expense list, the category list and the three manual-expense writes; every write refetches finance. */
export function useExpensesData(month: string | null) {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: FINANCE_KEY });
  const list = useQuery({
    queryKey: monthExpensesKey(month),
    queryFn: () => getExpenses({ month: month ?? undefined }),
    enabled: month !== null,
    // The error state has its own ลองอีกครั้ง (expenses·10); silent retries would hide it for seconds.
    retry: false,
  });
  const categories = useQuery({ queryKey: EXPENSE_CATEGORIES_KEY, queryFn: getExpenseCategories });
  const save = useMutation({
    mutationFn: ({ id, body }: { id: string | null; body: ExpenseWrite }) => (id === null ? createExpense(body) : updateExpense(id, body)),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: ({ id, pin }: { id: string; pin: string }) => deleteExpense(id, pin),
    onSuccess: refresh,
  });
  return { list, categories, save, remove };
}
