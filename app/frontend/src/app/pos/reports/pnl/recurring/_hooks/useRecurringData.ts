"use client";

import type { CreateRecurringExpense, RecurringExpense } from "@bar/contracts";
import { useMutation } from "@tanstack/react-query";
import { createRecurringExpense, endRecurringExpense } from "@/lib/api/finance";
import { useExpenseCategories, useRecurringExpenses, useRefreshFinance } from "../../_hooks/useFinanceQueries";

/** Templates, categories and the writes: add, end, and change = end the old then add the new (J2, P-5). */
export function useRecurringData() {
  const refresh = useRefreshFinance();
  const list = useRecurringExpenses();
  const categories = useExpenseCategories();
  const add = useMutation({ mutationFn: (body: CreateRecurringExpense) => createRecurringExpense(body), onSuccess: refresh });
  const end = useMutation({ mutationFn: (id: string) => endRecurringExpense(id), onSuccess: refresh });
  const change = useMutation({
    mutationFn: async ({ row, amount, firstMonth }: { row: RecurringExpense; amount: string; firstMonth: string }) => {
      await endRecurringExpense(row.id);
      return createRecurringExpense({ categoryId: row.categoryId, name: row.name, amount, firstMonth });
    },
    // P-5: refetch either way — after a failed second call the old template already shows ended.
    onSettled: refresh,
  });
  return { list, categories, add, end, change };
}
