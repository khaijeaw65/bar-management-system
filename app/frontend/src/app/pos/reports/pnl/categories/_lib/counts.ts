import type { ExpenseCategory, ExpenseRow, RecurringExpense } from "@bar/contracts";

export interface CountedCategory {
  category: ExpenseCategory;
  /** The selected month's expense rows in this category (counts = the expense list, AC 8). */
  expenses: number;
  /** Its open templates: active + upcoming. */
  templates: number;
}

export function countCategories(categories: readonly ExpenseCategory[], rows: readonly ExpenseRow[], templates: readonly RecurringExpense[]): CountedCategory[] {
  return categories.map((category) => ({
    category,
    expenses: rows.filter((row) => row.categoryId === category.id).length,
    templates: templates.filter((template) => template.categoryId === category.id && template.status !== "ended").length,
  }));
}

/** The header total: rows of the listed categories only, so a deleted category's rows leave it (board 31 → 30). */
export const listedTotal = (counted: readonly CountedCategory[]) => counted.reduce((sum, entry) => sum + entry.expenses, 0);
