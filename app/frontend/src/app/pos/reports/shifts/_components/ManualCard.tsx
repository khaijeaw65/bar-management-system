import type { ShiftDetail } from "@bar/contracts";
import { manualSub } from "../_lib/summary";
import { LockedManualRow } from "./LockedManualRow";
import { SummaryCard } from "./SummaryCard";

// ·1 hand-confirmed transfers with the ones never checked flagged (AC 9).
export function ManualCard({ detail }: Readonly<{ detail: ShiftDetail }>) {
  return (
    <SummaryCard title="โอนที่ยืนยันเอง" small={manualSub(detail)}>
      {detail.handConfirmed.length === 0 ? (
        <span className="text-small text-text-muted">ไม่มีโอนที่ยืนยันเองในกะนี้</span>
      ) : (
        <ul aria-label="โอนที่ยืนยันเอง" className="overflow-hidden rounded-btn border border-line">
          {detail.handConfirmed.map((row) => (
            <LockedManualRow key={row.paymentId} row={row} />
          ))}
        </ul>
      )}
      <span className="text-small text-text-faint">ปิดกะแล้วติ๊กเพิ่มไม่ได้ — รายการที่ยังไม่ตรวจคงสถานะนี้ (สรุปถูกล็อก)</span>
    </SummaryCard>
  );
}
