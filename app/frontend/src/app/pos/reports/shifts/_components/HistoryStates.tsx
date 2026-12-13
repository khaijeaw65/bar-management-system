import { Skeleton } from "@heroui/react";
import { History } from "lucide-react";

// ·5 empty and the loading rows; ·6 error is the shared LoadError in ShiftHistory.
export function HistoryEmpty() {
  return (
    <div className="flex flex-col items-center gap-3 px-2 py-12 text-center">
      <div className="flex size-16 items-center justify-center rounded-full border border-line bg-surface-raised text-text-muted">
        <History aria-hidden size={28} strokeWidth={1.75} />
      </div>
      <h2 className="text-heading">ยังไม่มีกะที่ปิดแล้ว</h2>
      <p className="max-w-120 text-body-md text-text-muted">ปิดกะครั้งแรกแล้วสรุปจะมาอยู่ที่นี่ — เจ้าของดูและตรวจทานได้จากโทรศัพท์</p>
    </div>
  );
}

export function HistorySkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลดประวัติกะ" className="flex flex-col gap-2">
      {[0, 1, 2, 3].map((index) => (
        <Skeleton key={index} className="h-14 w-full rounded-btn" />
      ))}
    </div>
  );
}
