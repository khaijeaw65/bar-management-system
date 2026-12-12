import type { StockListItem } from "@bar/contracts";
import Link from "next/link";
import { baseToTyped, formatStock, trimQuantity, UNIT_WORDS } from "@/lib/stock/quantity";
import { cn } from "@/lib/utils/cn";
import type { ContainerOpener } from "../_hooks/useContainerOpen";
import { CATEGORY_LABELS } from "../_lib/filter";
import { openStateOf } from "../_lib/open-copy";
import { OpenAction } from "./OpenAction";
import { OpenStatus } from "./OpenStatus";
import { StockStatusBadge } from "./StockStatusBadge";

function metaOf(item: StockListItem): string {
  if (item.category === "C") return "ไม่มีคงเหลือ";
  const word = UNIT_WORDS[item.unit];
  if (item.containerName === null || item.containerSize === null) return word;
  return `${word} · ${item.containerName} ${trimQuantity(item.containerSize)} ${word}`;
}

function warningOf(item: StockListItem): string | null {
  if (item.category === "C" || item.lowStockThreshold === null) return null;
  const unit = item.containerName ?? UNIT_WORDS[item.unit];
  return `เตือนที่ ${baseToTyped(item.lowStockThreshold, item.containerName ? item.containerSize : null)} ${unit}`;
}

function autoOf(item: StockListItem): string {
  if (item.category === "C") return "—";
  return item.auto86Enabled ? "เปิด" : "ปิด";
}

const cell = "border-b border-line-hairline px-3 py-3 align-top";

// BRIEF-102 P-6: the manager list gains ภาชนะที่เปิดอยู่ after คงเหลือ — the bar text and, on openable rows, the button.
interface StockRowProps {
  item: StockListItem;
  opener: ContainerOpener;
  canOpen: boolean;
  /** The หมวด column is gone below xl, so its text moves under the name. */
  belowXl: boolean;
}

export function StockRow({ item, opener, canOpen, belowXl }: Readonly<StockRowProps>) {
  const warning = warningOf(item);
  const open = openStateOf(item);

  return (
    <tr className={cn("hover:bg-surface-press", opener.freshId === item.id && "bg-accent-soft")}>
      <th scope="row" className={cn(cell, "text-left font-normal")}>
        <Link href={`/pos/stock/${item.id}`} className="block text-body-strong text-text-body md:truncate">
          {item.name}
        </Link>
        {belowXl ? <span className="block text-small text-text-muted">{`${CATEGORY_LABELS[item.category]} · ${metaOf(item)}`}</span> : null}
      </th>
      <td className={cn(cell, "hidden xl:table-cell")}>
        <span className="text-label text-text-body">{CATEGORY_LABELS[item.category]}</span>
        <span className="block text-small text-text-muted">{metaOf(item)}</span>
      </td>
      <td className={cn(cell, "text-right")}>
        <span className={cn("block tabular-nums", item.status === "out" ? "text-text-danger" : "text-text-body")}>
          {formatStock(item)}
        </span>
        {warning ? <span className="block text-small text-text-muted">{warning}</span> : null}
      </td>
      <td className={cell}>
        {/* Side by side with a small button, so the row keeps its BRIEF-099 height. */}
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <OpenStatus name={item.name} state={open} />
          </div>
          <OpenAction item={item} state={open} opener={opener} canOpen={canOpen} size="sm" />
        </div>
      </td>
      <td className={cell}>{item.status ? <StockStatusBadge status={item.status} /> : null}</td>
      <td className={cn(cell, "hidden text-text-muted xl:table-cell")}>{autoOf(item)}</td>
    </tr>
  );
}
