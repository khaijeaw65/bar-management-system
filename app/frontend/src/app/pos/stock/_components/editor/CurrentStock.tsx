import type { InventoryItem } from "@bar/contracts";
import { formatStock } from "@/lib/stock/quantity";
import { formatTHB } from "@/lib/utils/format";
import { toFixedScaled, toScaled } from "@/lib/stock/decimal";

// Edit mode: stock and cost change only through receive / count (CD-17, CD-18), never in this form.
function averageCostLabel(item: InventoryItem): string {
  if (item.averageCost === null) return "—";
  const cost = toScaled(item.averageCost, 4);
  const size = toScaled(item.containerSize ?? "0", 3);
  if (cost === null || item.containerName === null || size === null || size === BigInt(0)) {
    return `${formatTHB(item.averageCost)} / หน่วย`;
  }
  // average cost is per base unit; × size → per container, at satang.
  const perContainer = toFixedScaled((cost * size + BigInt(50000)) / BigInt(100000), 2);
  return `${formatTHB(perContainer)} / ${item.containerName}`;
}

export function CurrentStock({ item }: Readonly<{ item: InventoryItem }>) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="flex flex-col">
        <span className="text-small text-text-muted">คงเหลือ</span>
        <span className="text-body-strong text-text-body">{formatStock(item)}</span>
      </div>
      <div className="flex flex-col">
        <span className="text-small text-text-muted">ต้นทุนเฉลี่ย</span>
        <span className="text-body-strong text-text-body">{averageCostLabel(item)}</span>
      </div>
    </div>
  );
}
