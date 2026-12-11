"use client";

import { usePermissions } from "@/lib/permissions/usePermissions";
import { BarStockList } from "./BarStockList";
import { StockList } from "./StockList";

// P-6: one route, the layout by permission — the manager list with cost and editing, or the bar list without.
export function StockScreen() {
  const { can } = usePermissions();
  return can("inventory:manage") ? <StockList /> : <BarStockList />;
}
