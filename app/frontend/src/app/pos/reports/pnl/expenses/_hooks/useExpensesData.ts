"use client";

import type { ExpenseWrite } from "@bar/contracts";
import { useMutation } from "@tanstack/react-query";
import { createExpense, deleteExpense, updateExpense } from "@/lib/api/finance";
import { useExpenseCategories, useMonthExpenses, useRefreshFinance } from "../../_hooks/useFinanceQueries";

/** The month's expense list, the category list and the three manual-expense writes; every write refetches finance. */
export function useExpensesData(month: string | null) {
  const refresh = useRefreshFinance();
  const list = useMonthExpenses(month);
  const categories = useExpenseCategories();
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
