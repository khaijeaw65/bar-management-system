"use client";

import { Button } from "@heroui/react";
import { StockError, StockSkeleton } from "../../_components/StockStates";
import type { useStockItems } from "../../_hooks/useStockItems";
import type { useHistory } from "../_hooks/useHistory";
import { historyRow } from "../_lib/history-copy";
import { HistoryCards } from "./HistoryCards";
import { HistoryEmpty } from "./HistoryEmpty";
import { HistoryTable } from "./HistoryTable";

interface HistoryBodyProps {
  history: ReturnType<typeof useHistory>;
  stock: ReturnType<typeof useStockItems>;
  phone: boolean;
}

// P-9 states: skeleton · empty · error + ลองอีกครั้ง; then the rows and โหลดเพิ่ม while there is a next page.
export function HistoryBody({ history, stock, phone }: Readonly<HistoryBodyProps>) {
  if (history.isError || stock.isError) {
    return <StockError title="โหลดประวัติไม่สำเร็จ" onRetry={() => void (history.isError ? history.refetch() : stock.refetch())} />;
  }
  // The stock list gives each row its container display, so the rows wait for it too.
  if (history.isPending || stock.isPending) return <StockSkeleton label="กำลังโหลดประวัติสต็อก" />;
  const byId = new Map(stock.data.map((item) => [item.id, item]));
  const rows = history.data.pages.flatMap((page) => page.items).map((row) => historyRow(row, byId.get(row.inventoryItemId)));
  if (rows.length === 0) return <HistoryEmpty />;

  return (
    <div className="flex flex-col gap-3">
      {phone ? <HistoryCards rows={rows} /> : <HistoryTable rows={rows} />}
      {history.hasNextPage ? (
        <Button variant="secondary" className="self-center" isPending={history.isFetchingNextPage} onPress={() => void history.fetchNextPage()}>
          โหลดเพิ่ม
        </Button>
      ) : null}
    </div>
  );
}
