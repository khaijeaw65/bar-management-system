"use client";

import { StockError, StockSkeleton } from "../../_components/StockStates";
import type { useStockOverrides } from "../../_hooks/useStockOverrides";
import { overrideView } from "../_lib/override-copy";
import { OverrideCards } from "./OverrideCards";
import { OverridesEmpty } from "./OverridesEmpty";
import { OverrideTable } from "./OverrideTable";

interface OverridesBodyProps {
  query: ReturnType<typeof useStockOverrides>;
  phone: boolean;
  onCheck: (id: string) => void;
}

// override ·1–3: rows, or the loading skeleton, the empty copy, the error + ลองอีกครั้ง.
export function OverridesBody({ query, phone, onCheck }: Readonly<OverridesBodyProps>) {
  if (query.isError) return <StockError title="โหลดรายการ ยังมีของ ไม่สำเร็จ" onRetry={() => void query.refetch()} />;
  if (query.isPending) return <StockSkeleton label="กำลังโหลดรายการ ยังมีของ" />;
  if (query.data.items.length === 0) return <OverridesEmpty />;
  const rows = query.data.items.map(overrideView);
  return phone ? <OverrideCards rows={rows} onCheck={onCheck} /> : <OverrideTable rows={rows} onCheck={onCheck} />;
}
