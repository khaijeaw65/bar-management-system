"use client";

import { StockError, StockSkeleton } from "../../_components/StockStates";
import type { useCountData } from "../_hooks/useCountData";
import { sheetRows } from "../_lib/count-sheet";
import { CountSheet } from "./CountSheet";
import { VarianceView } from "./VarianceView";

// shared loss·2 / ·4: skeleton and error; then the blind sheet (none or a draft) or the submitted variance.
export function CountBody({ data, phone }: Readonly<{ data: ReturnType<typeof useCountData>; phone: boolean }>) {
  if (data.isError) return <StockError title="โหลดการนับไม่สำเร็จ" onRetry={data.retry} />;
  if (!data.current.isSuccess || !data.stock.isSuccess || data.today === null) return <StockSkeleton label="กำลังโหลดการนับ" />;
  const current = data.current.data;
  if (current !== null && current.status === "submitted") {
    return <VarianceView variance={current} items={data.stock.data} phone={phone} />;
  }
  return <CountSheet rows={sheetRows(data.stock.data)} draft={current} today={data.today} phone={phone} />;
}
