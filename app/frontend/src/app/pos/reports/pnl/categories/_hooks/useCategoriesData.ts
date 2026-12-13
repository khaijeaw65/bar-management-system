"use client";

import type { UpdateExpenseCategory } from "@bar/contracts";
import { useMutation } from "@tanstack/react-query";
import { createExpenseCategory, deleteExpenseCategory, updateExpenseCategory } from "@/lib/api/finance";
import { useExpenseCategories, useMonthExpenses, useRecurringExpenses, useRefreshFinance } from "../../_hooks/useFinanceQueries";

/** Categories, the shared month's rows and the templates (for the counts), and the category writes. */
export function useCategoriesData(month: string | null) {
  const refresh = useRefreshFinance();
  const categories = useExpenseCategories();
  const rows = useMonthExpenses(month);
  const templates = useRecurringExpenses();
  const create = useMutation({ mutationFn: (name: string) => createExpenseCategory(name), onSuccess: refresh });
  const update = useMutation({ mutationFn: ({ id, body }: { id: string; body: UpdateExpenseCategory }) => updateExpenseCategory(id, body), onSuccess: refresh });
  const remove = useMutation({ mutationFn: ({ id, pin }: { id: string; pin: string }) => deleteExpenseCategory(id, pin), onSuccess: refresh });
  return { categories, rows, templates, create, update, remove };
}
