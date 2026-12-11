import type { StockListItem } from "@bar/contracts";
import { formatStock } from "@/lib/stock/quantity";
import { cn } from "@/lib/utils/cn";
import type { ContainerOpener } from "../_hooks/useContainerOpen";
import { metaOf, openStateOf } from "../_lib/open-copy";
import { OpenAction } from "./OpenAction";
import { OpenStatus } from "./OpenStatus";

const cell = "border-b border-line-hairline px-3 py-3 align-middle";

interface BarStockRowProps {
  item: StockListItem;
  opener: ContainerOpener;
  canOpen: boolean;
}

// P-12: name + meta, คงเหลือ, the open container, the button; the just-opened row is highlighted while its Toast shows.
export function BarStockRow({ item, opener, canOpen }: Readonly<BarStockRowProps>) {
  const state = openStateOf(item);

  return (
    <tr className={cn(opener.freshId === item.id && "bg-accent-soft")}>
      {/* The row's name is the item name alone; the meta line is a second line of the same cell. */}
      <th scope="row" aria-label={item.name} className={cn(cell, "text-left font-normal")}>
        <span className="block text-body-strong text-text-body">{item.name}</span>
        <span className="block text-small text-text-muted">{metaOf(item)}</span>
      </th>
      <td className={cn(cell, "text-right tabular-nums", item.status === "out" ? "text-text-danger" : "text-text-body")}>
        {formatStock(item)}
      </td>
      <td className={cell}>
        <OpenStatus name={item.name} state={state} />
      </td>
      <td className={cn(cell, "text-right")}>
        <OpenAction item={item} state={state} opener={opener} canOpen={canOpen} />
      </td>
    </tr>
  );
}
