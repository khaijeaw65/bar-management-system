"use client";

import { Eye } from "lucide-react";
import { usePermissions } from "@/lib/permissions/usePermissions";
import { useContainerOpen } from "../_hooks/useContainerOpen";
import { useStockList } from "../_hooks/useStockList";
import { BarStockTable } from "./BarStockTable";
import { StockEmpty } from "./StockEmpty";
import { StockListError } from "./StockListError";
import { StockListSkeleton } from "./StockListSkeleton";
import { StockSearch } from "./StockSearch";

/** P-12 bar layout (CD-17 open·1): read-only list without cost, chips or editor links; open a container per row. */
export function BarStockList() {
  const list = useStockList();
  const opener = useContainerOpen();
  const { can } = usePermissions();

  if (list.items.isError) return <StockListError onRetry={() => void list.items.refetch()} />;
  if (list.items.isPending) return <StockListSkeleton />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline gap-2">
        <h1 className="text-title">สต็อก</h1>
        <span className="text-small text-text-muted">{list.items.data.length} รายการ</span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <StockSearch query={list.query} onQuery={list.setQuery} />
        <span className="inline-flex items-center gap-1.5 text-small text-text-muted">
          <Eye size={16} aria-hidden />
          ดูอย่างเดียว · กด เปิดของใหม่ ได้ทุกครั้งที่เปิดขวด ถัง หรือแพ็คใหม่
        </span>
      </div>
      {list.visible.length === 0 ? (
        <StockEmpty noItems={list.items.data.length === 0} />
      ) : (
        <BarStockTable items={list.visible} opener={opener} canOpen={can("inventory:open_container")} />
      )}
    </div>
  );
}
