import type { StockCountDraft, StockListItem } from "@bar/contracts";
import { checkCountRow, entryFromBase, type CountEntry, type RowCheck } from "@/lib/stock/count";
import { UNIT_WORDS, trimQuantity } from "@/lib/stock/quantity";

// BRIEF-108 P-6: every countable item (active, A or B) from the stock list, by name; a draft fills its rows and a
// draft line whose item is no longer countable is left out.
export interface SheetRow {
  item: StockListItem;
  category: string;
  container: string;
  containerUnit: string;
  restUnit: string | null;
}

export type Entries = Record<string, CountEntry>;

export function sheetRows(items: readonly StockListItem[]): SheetRow[] {
  return items
    .filter((item) => item.isActive && item.category !== "C")
    .map((item) => {
      const hasContainer = item.containerName !== null && item.containerSize !== null;
      return {
        item,
        category: item.category === "A" ? "A · นับแม่น" : "B · คร่าว ๆ",
        container: hasContainer ? `${item.containerName} ${trimQuantity(item.containerSize ?? "")} ${UNIT_WORDS[item.unit]}` : "—",
        containerUnit: hasContainer ? (item.containerName ?? "") : UNIT_WORDS[item.unit],
        restUnit: hasContainer ? UNIT_WORDS[item.unit] : null,
      };
    });
}

export function initialEntries(rows: readonly SheetRow[], draft: StockCountDraft | null): Entries {
  const counted = new Map((draft === null ? [] : draft.lines).map((line) => [line.inventoryItemId, line.countedQty]));
  return Object.fromEntries(rows.map((row) => [row.item.id, entryFromBase(counted.get(row.item.id) ?? null, row.item)]));
}

const EMPTY: CountEntry = { containers: "", rest: "" };
export const entryOf = (entries: Entries, id: string): CountEntry => entries[id] ?? EMPTY;

export interface SheetCheck {
  rows: Map<string, RowCheck>;
  filled: number;
  errors: number;
  blank: number;
  firstError: string | null;
}

/** P-7: field errors, filled and blank rows, and the first error for the Alert body. */
export function checkSheet(rows: readonly SheetRow[], entries: Entries): SheetCheck {
  const checks = new Map(rows.map((row) => [row.item.id, checkCountRow(entryOf(entries, row.item.id), row.item)]));
  const all = [...checks.values()];
  return {
    rows: checks,
    filled: all.filter((check) => check.filled).length,
    errors: all.reduce((total, check) => total + (check.containersError ? 1 : 0) + (check.restError ? 1 : 0), 0),
    blank: all.filter((check) => !check.filled).length,
    firstError: all.find((check) => check.firstError !== null)?.firstError ?? null,
  };
}

/** P-6: the PUT body — every sheet row, typed → base units, blank → null. */
export function sheetLines(rows: readonly SheetRow[], check: SheetCheck) {
  return rows.map((row) => ({ inventoryItemId: row.item.id, countedQty: check.rows.get(row.item.id)?.counted ?? null }));
}
