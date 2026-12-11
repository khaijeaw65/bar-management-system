import type { InventoryItem } from "@bar/contracts";
import Link from "next/link";
import { baseToTyped, formatStock, trimQuantity, UNIT_WORDS } from "@/lib/stock/quantity";
import { cn } from "@/lib/utils/cn";
import { CATEGORY_LABELS } from "../_lib/filter";
import { StockStatusBadge } from "./StockStatusBadge";

function metaOf(item: InventoryItem): string {
  if (item.category === "C") return "ไม่มีคงเหลือ";
  const word = UNIT_WORDS[item.unit];
  if (item.containerName === null || item.containerSize === null) return word;
  return `${word} · ${item.containerName} ${trimQuantity(item.containerSize)} ${word}`;
}

function warningOf(item: InventoryItem): string | null {
  if (item.category === "C" || item.lowStockThreshold === null) return null;
  const unit = item.containerName ?? UNIT_WORDS[item.unit];
  return `เตือนที่ ${baseToTyped(item.lowStockThreshold, item.containerName ? item.containerSize : null)} ${unit}`;
}

function autoOf(item: InventoryItem): string {
  if (item.category === "C") return "—";
  return item.auto86Enabled ? "เปิด" : "ปิด";
}

const cell = "border-b border-line-hairline px-3 py-3 align-top";

export function StockRow({ item }: Readonly<{ item: InventoryItem }>) {
  const warning = warningOf(item);

  return (
    <tr className="hover:bg-surface-press">
      <th scope="row" className={cn(cell, "text-left font-normal")}>
        <Link href={`/pos/stock/${item.id}`} className="block text-body-strong text-text-body md:truncate">
          {item.name}
        </Link>
      </th>
      <td className={cn(cell, "hidden md:table-cell")}>
        <span className="text-label text-text-body">{CATEGORY_LABELS[item.category]}</span>
        <span className="block text-small text-text-muted">{metaOf(item)}</span>
      </td>
      <td className={cn(cell, "text-right")}>
        <span className={cn("block tabular-nums", item.status === "out" ? "text-text-danger" : "text-text-body")}>
          {formatStock(item)}
        </span>
        {warning ? <span className="block text-small text-text-muted">{warning}</span> : null}
      </td>
      <td className={cell}>{item.status ? <StockStatusBadge status={item.status} /> : null}</td>
      <td className={cn(cell, "hidden text-text-muted md:table-cell")}>{autoOf(item)}</td>
    </tr>
  );
}
