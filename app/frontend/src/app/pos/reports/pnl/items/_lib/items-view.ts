import type { PnlItem } from "@bar/contracts";

// BRIEF-135 P-5: the chips and the sort work on the rows already loaded.

export type RecipeFilter = "all" | "with" | "without";
export type ItemSort = "profit" | "margin";

export const RECIPE_FILTERS = [
  { key: "all", label: "ทั้งหมด", matches: () => true },
  { key: "with", label: "มีสูตร", matches: (item: PnlItem) => item.hasRecipe },
  { key: "without", label: "ไม่มีสูตร", matches: (item: PnlItem) => !item.hasRecipe },
] as const satisfies ReadonlyArray<{ key: RecipeFilter; label: string; matches: (item: PnlItem) => boolean }>;

export const ITEM_SORTS = [
  { key: "profit", label: "กำไรรวม" },
  { key: "margin", label: "margin %" },
] as const satisfies ReadonlyArray<{ key: ItemSort; label: string }>;

function byMargin(left: PnlItem, right: PnlItem): number {
  if (left.marginPct !== null && right.marginPct !== null) {
    const difference = Number(right.marginPct) - Number(left.marginPct);
    if (difference !== 0) return difference;
  } else if (left.marginPct !== right.marginPct) {
    return left.marginPct === null ? 1 : -1;
  }
  return left.name.localeCompare(right.name, "th");
}

/** "profit" keeps the API's order (profit first, no recipe last). */
export function shownItems(items: readonly PnlItem[], filter: RecipeFilter, sort: ItemSort): PnlItem[] {
  const chosen = RECIPE_FILTERS.find((entry) => entry.key === filter);
  const rows = chosen ? items.filter(chosen.matches) : [...items];
  return sort === "margin" ? rows.sort(byMargin) : rows;
}
