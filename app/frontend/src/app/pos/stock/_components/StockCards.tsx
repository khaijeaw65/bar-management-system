import type { StockListItem } from "@bar/contracts";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { formatStock } from "@/lib/stock/quantity";
import { cn } from "@/lib/utils/cn";
import type { ContainerOpener } from "../_hooks/useContainerOpen";
import { CATEGORY_LABELS } from "../_lib/filter";
import { listMetaOf, listWarningOf } from "../_lib/list-copy";
import { hasContainer, openStateOf } from "../_lib/open-copy";
import { OpenAction } from "./OpenAction";
import { OpenStatus } from "./OpenStatus";
import { StockStatusBadge } from "./StockStatusBadge";

interface StockCardProps {
  item: StockListItem;
  opener: ContainerOpener;
  canOpen: boolean;
}

// CD-16 list · 390: name and status, category and container, what is left; the open line is BRIEF-102's column.
function StockCard({ item, opener, canOpen }: Readonly<StockCardProps>) {
  const warning = listWarningOf(item);
  const open = openStateOf(item);

  return (
    <li className={cn("flex flex-col gap-0.5 rounded-card border border-line px-3 py-2.5", opener.freshId === item.id ? "bg-accent-soft" : "bg-surface-card")}>
      <div className="flex items-center gap-3">
        <Link href={`/pos/stock/${item.id}`} className="min-w-0 flex-1 truncate text-body-strong text-text-body">
          {item.name}
        </Link>
        {item.status ? <StockStatusBadge status={item.status} /> : null}
        <ChevronRight size={16} aria-hidden className="shrink-0 text-text-faint" />
      </div>
      <span className="truncate text-small text-text-muted">{`${CATEGORY_LABELS[item.category]} · ${listMetaOf(item)}`}</span>
      <span className="text-small tabular-nums text-text-muted">
        <span className={item.status === "out" ? "text-text-danger" : "text-text-body"}>คงเหลือ {formatStock(item)}</span>
        {warning ? ` · ${warning}` : null}
      </span>
      {hasContainer(item) && item.category !== "C" ? (
        <div className="mt-2 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <OpenStatus name={item.name} state={open} />
          </div>
          <OpenAction item={item} state={open} opener={opener} canOpen={canOpen} size="sm" />
        </div>
      ) : null}
    </li>
  );
}

interface StockCardsProps {
  items: StockListItem[];
  opener: ContainerOpener;
  canOpen: boolean;
}

export function StockCards({ items, opener, canOpen }: Readonly<StockCardsProps>) {
  return (
    <ul aria-label="รายการสต็อก" className="flex flex-col gap-2">
      {items.map((item) => (
        <StockCard key={item.id} item={item} opener={opener} canOpen={canOpen} />
      ))}
    </ul>
  );
}
