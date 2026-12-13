"use client";

import { LoadError } from "@/components/ui/LoadError";
import { useShiftHistory } from "../_hooks/useShiftHistory";
import { HistoryRow } from "./HistoryRow";
import { HistoryEmpty, HistorySkeleton } from "./HistoryStates";
import { HistoryToolbar } from "./HistoryToolbar";

// closed · หลังร้าน ·4 ·5 ·6 and phone · 390 history (AC 5–8, 13).
export function ShiftHistory() {
  const history = useShiftHistory();
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <header className="flex min-w-0 flex-col gap-0.5 border-b border-line-hairline pb-3">
        <nav aria-label="ตำแหน่งหน้า" className="truncate text-small text-text-faint">
          รายงาน › ประวัติกะ
        </nav>
        <h1 className="truncate text-title">ประวัติกะ</h1>
      </header>
      {history.isError ? (
        <LoadError title="โหลดประวัติกะไม่สำเร็จ" description="ตรวจการเชื่อมต่อแล้วลองอีกครั้ง" onRetry={history.retry} />
      ) : (
        <HistoryToolbar range={history.range} filter={history.filter} counts={history.counts} onRange={history.changeRange} onFilter={history.changeFilter} />
      )}
      {history.isPending ? <HistorySkeleton /> : null}
      {!history.isPending && !history.isError && history.counts.all === 0 ? <HistoryEmpty /> : null}
      {history.rows.length > 0 ? (
        <ul aria-label="กะที่ปิดแล้ว" className="overflow-hidden rounded-card border border-line bg-surface-card">
          {history.rows.map((item) => (
            <HistoryRow key={item.id} item={item} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
