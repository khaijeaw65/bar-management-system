"use client";

import type { useLossList } from "../_hooks/useLossList";
import { lossRowView, lossTiles } from "../_lib/loss-copy";
import { LossCards } from "./LossCards";
import { StockError, StockSkeleton } from "../../_components/StockStates";
import { LossEmpty } from "./LossStates";
import { LossTable } from "./LossTable";
import { LossTiles } from "./LossTiles";

// An error wins over cached rows: the board shows loss·4 and its retry, not stale numbers.
export function LossBody({ list, phone }: Readonly<{ list: ReturnType<typeof useLossList>; phone: boolean }>) {
  if (list.isError) return <StockError title="โหลดรายงานของหายไม่สำเร็จ" onRetry={list.retry} />;
  const { stockById, threshold } = list.basics;
  if (list.isPending || !list.all.data || !list.rows.data || threshold === null) return <StockSkeleton label="กำลังโหลดรายงานของหาย" />;
  if (list.rows.data.items.length === 0) return <LossEmpty />;

  const rows = list.rows.data.items.map((row) => lossRowView(row, stockById.get(row.inventoryItemId)));
  return (
    <div className="flex flex-col gap-4">
      <LossTiles tiles={lossTiles(list.all.data.items, stockById, threshold, list.periodText)} />
      {phone ? <LossCards rows={rows} search={list.search} /> : <LossTable rows={rows} search={list.search} />}
    </div>
  );
}
