import type { StockListItem } from "@bar/contracts";
import { baseToTyped, trimQuantity, UNIT_WORDS } from "@/lib/stock/quantity";

// The manager list's row texts, shared by the table (BRIEF-099) and the phone cards (BRIEF-126 P-5).

/** "ml · ขวด 700 ml", no container → the unit alone, category C → "ไม่มีคงเหลือ". */
export function listMetaOf(item: StockListItem): string {
  if (item.category === "C") return "ไม่มีคงเหลือ";
  const word = UNIT_WORDS[item.unit];
  if (item.containerName === null || item.containerSize === null) return word;
  return `${word} · ${item.containerName} ${trimQuantity(item.containerSize)} ${word}`;
}

/** "เตือนที่ 2 ขวด" when a low-stock threshold is set, else null. */
export function listWarningOf(item: StockListItem): string | null {
  if (item.category === "C" || item.lowStockThreshold === null) return null;
  const unit = item.containerName ?? UNIT_WORDS[item.unit];
  return `เตือนที่ ${baseToTyped(item.lowStockThreshold, item.containerName ? item.containerSize : null)} ${unit}`;
}
