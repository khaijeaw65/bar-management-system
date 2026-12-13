import type { ExpenseCategory } from "@bar/contracts";

/** The categories a picker offers: active, not the system one (AC 2) — plus `keep`, an edited row's own, so it still shows. */
export function pickable(categories: readonly ExpenseCategory[], keep: string | null = null): ExpenseCategory[] {
  return categories.filter((entry) => (entry.isActive && !entry.isSystem) || entry.id === keep);
}

export const categoryOptions = (categories: readonly ExpenseCategory[]) => categories.map((entry) => ({ value: entry.id, label: entry.name }));
