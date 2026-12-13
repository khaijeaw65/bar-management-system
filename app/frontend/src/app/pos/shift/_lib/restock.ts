import type { StockListItem } from "@bar/contracts";
import { formatStock, STATUS_WORDS } from "@/lib/stock/quantity";

// P-3: ③ filters GET /inventory/items on the client; P-10: the board's quantity text and status chip.
const SEARCH_LIMIT = 8;

/** Low list = status low / out and not category C, in API order. */
export function lowItems(items: StockListItem[]): StockListItem[] {
  return items.filter((item) => item.category !== "C" && (item.status === "low" || item.status === "out"));
}

/** "เหลือ 1 ขวด + 100 ml" (containers + the remainder in the base unit). */
export function quantityText(item: StockListItem): string {
  return `เหลือ ${formatStock(item)}`;
}

/** ใกล้หมด / หมด, or null for an item at a normal level (added through the search). */
export function statusWord(item: StockListItem): string | null {
  if (item.status === "low" || item.status === "out") return STATUS_WORDS[item.status];
  return null;
}

/** Case-insensitive name substring over the same list, without the rows already shown. */
export function searchItems(items: StockListItem[], query: string, shown: ReadonlySet<string>): StockListItem[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return [];
  return items.filter((item) => !shown.has(item.id) && item.name.toLowerCase().includes(needle)).slice(0, SEARCH_LIMIT);
}
