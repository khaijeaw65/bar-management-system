import type { ShiftDetail } from "@bar/contracts";
import { Lock, Receipt } from "lucide-react";
import { formatInstantClock } from "@/lib/utils/business-date";
import { carriedTabsLine } from "../_lib/summary";
import { ResultRow } from "./ResultRow";
import { SummaryCard } from "./SummaryCard";

// ·1 ผลตอนปิดกะ: the carried-tables count (DR-065) and the lock row only — the other board rows have no data (P-9).
export function CloseResultCard({ detail, closedAt, closedBy }: Readonly<{ detail: ShiftDetail; closedAt: string; closedBy: string }>) {
  const tabs = carriedTabsLine(detail.openTabCount);
  return (
    <SummaryCard title="ผลตอนปิดกะ" small={`ปิดโดย ${closedBy} ${formatInstantClock(closedAt)}`}>
      {tabs ? <ResultRow icon={Receipt} title={tabs} sub={null} /> : null}
      <ResultRow icon={Lock} title="สรุปถูกล็อกแล้ว" sub="ตัวเลขไม่เปลี่ยนแม้มีการคืนเงินหลังปิด" />
    </SummaryCard>
  );
}
