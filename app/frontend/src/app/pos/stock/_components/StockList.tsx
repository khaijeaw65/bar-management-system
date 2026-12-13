"use client";

import { usePermissions } from "@/lib/permissions/usePermissions";
import { useContainerOpen } from "../_hooks/useContainerOpen";
import { useIsPhone } from "../_hooks/useIsPhone";
import { useStockList } from "../_hooks/useStockList";
import { StockCards } from "./StockCards";
import { StockEmpty } from "./StockEmpty";
import { StockFilters } from "./StockFilters";
import { StockListError } from "./StockListError";
import { StockListSkeleton } from "./StockListSkeleton";
import { StockTable } from "./StockTable";
import { StockToolbar } from "./StockToolbar";

export function StockList() {
  const list = useStockList();
  const opener = useContainerOpen();
  const { can } = usePermissions();
  const Rows = useIsPhone() ? StockCards : StockTable;

  // An error wins over cached rows: the board shows list·4 and its retry, not stale numbers.
  if (list.items.isError) return <StockListError onRetry={() => void list.items.refetch()} />;
  if (list.items.isPending) return <StockListSkeleton />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline gap-2">
        <h1 className="text-title">สต็อก</h1>
        <span className="text-small text-text-muted">{list.items.data.length} รายการ</span>
      </div>
      <StockToolbar query={list.query} onQuery={list.setQuery} />
      <StockFilters selected={list.filter} counts={list.counts} onSelect={list.setFilter} />
      {list.visible.length === 0 ? (
        <StockEmpty noItems={list.items.data.length === 0} />
      ) : (
        <Rows items={list.visible} opener={opener} canOpen={can("inventory:open_container")} />
      )}
    </div>
  );
}
