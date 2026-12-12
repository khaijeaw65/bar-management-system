import type { StockCountVariance, StockListItem } from "@bar/contracts";
import { formatDifference, formatDifferenceValue } from "@/lib/stock/count";
import { formatContainers } from "@/lib/stock/signed";
import { compareQty } from "@/lib/stock/loss";

export interface VarianceRowView {
  id: string;
  name: string;
  counted: string;
  system: string;
  diff: string;
  value: string;
  negative: boolean;
}

// P-8: a line keeps its container display from the stock list; an item missing there (archived) shows base units.
export function varianceRows(variance: StockCountVariance, items: readonly StockListItem[]): VarianceRowView[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return variance.lines.map((line) => {
    const item = byId.get(line.inventoryItemId);
    const shape = item ? item : { unit: line.unit, containerName: null, containerSize: null };
    return {
      id: line.inventoryItemId,
      name: line.name,
      counted: formatContainers(line.countedQty, shape),
      system: formatContainers(line.systemQty, shape),
      diff: formatDifference(line.difference, line.systemQty, line.unit),
      value: formatDifferenceValue(line.differenceValue),
      negative: compareQty(line.difference, "0") < 0,
    };
  });
}

/** k = lines with a difference ≠ 0. */
export function differingLines(variance: StockCountVariance): number {
  return variance.lines.filter((line) => compareQty(line.difference, "0") !== 0).length;
}

export function confirmLabel(differing: number): string {
  return differing === 0 ? "ยืนยันการนับ" : `ยืนยันปรับยอด ${differing} รายการ`;
}
