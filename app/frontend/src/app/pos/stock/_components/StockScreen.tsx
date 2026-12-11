"use client";

import { usePermissions } from "@/lib/permissions/usePermissions";
import { BarStockList } from "./BarStockList";
import { StockList } from "./StockList";
import { StockTabs } from "./StockTabs";

// P-6: one route, the layout by permission — the manager list with cost and editing, or the bar list without.
// BRIEF-106 P-2: only the manager layout carries the stock tabs.
export function StockScreen() {
  const { can } = usePermissions();
  if (!can("inventory:manage")) return <BarStockList />;
  return (
    <>
      <StockTabs current="items" />
      <StockList />
    </>
  );
}
