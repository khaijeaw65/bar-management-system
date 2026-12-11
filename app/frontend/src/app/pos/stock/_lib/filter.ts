import type { InventoryItem } from "@bar/contracts";

// BRIEF-099 P-4: the board's chips (Screen.dc.html `filters`), filtered on the client so counts ignore the search.
export const STOCK_FILTERS = [
  { key: "all", label: "ทั้งหมด" },
  { key: "A", label: "A · นับแม่น" },
  { key: "B", label: "B · คร่าว ๆ" },
  { key: "C", label: "C · ไม่นับ" },
  { key: "low", label: "ใกล้หมด / หมด" },
] as const;

export type StockFilter = (typeof STOCK_FILTERS)[number]["key"];

function matchesFilter(item: InventoryItem, filter: StockFilter): boolean {
  if (filter === "all") return true;
  if (filter === "low") return item.status === "low" || item.status === "out";
  return item.category === filter;
}

/** Search is trimmed, case-insensitive, a substring of the name. */
export function filterStock(items: readonly InventoryItem[], filter: StockFilter, query: string): InventoryItem[] {
  const needle = query.trim().toLowerCase();
  return items.filter((item) => matchesFilter(item, filter) && item.name.toLowerCase().includes(needle));
}

export function countByFilter(items: readonly InventoryItem[]): Record<StockFilter, number> {
  return {
    all: items.length,
    A: items.filter((item) => matchesFilter(item, "A")).length,
    B: items.filter((item) => matchesFilter(item, "B")).length,
    C: items.filter((item) => matchesFilter(item, "C")).length,
    low: items.filter((item) => matchesFilter(item, "low")).length,
  };
}

export const CATEGORY_LABELS: Record<InventoryItem["category"], string> = {
  A: "A · นับแม่น",
  B: "B · คร่าว ๆ",
  C: "C · ไม่นับ",
};
