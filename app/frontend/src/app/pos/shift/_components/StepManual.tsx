import type { CurrentShift, HandConfirmedItem } from "@bar/contracts";
import { CircleCheck } from "lucide-react";
import { InfoLine } from "./InfoLine";
import { ManualRow } from "./ManualRow";

interface StepManualProps {
  current: CurrentShift;
  tickingId: string | null;
  isLocked: boolean;
  onTick: (row: HandConfirmedItem, on: boolean) => void;
}

// ② transfers a staff member confirmed by hand; an unticked one shows ยังไม่ตรวจ to the owner, never blocks (AC 8).
export function StepManual({ current, tickingId, isLocked, onTick }: Readonly<StepManualProps>) {
  if (current.handConfirmed.length === 0) return <InfoLine icon={CircleCheck} text="ไม่มีโอนที่ยืนยันเองในกะนี้ — ไม่ต้องตรวจ" />;
  return (
    <div className="flex flex-col gap-2.5">
      <ul aria-label="โอนที่ยืนยันเอง" className="overflow-hidden rounded-btn border border-line">
        {current.handConfirmed.map((row) => (
          <ManualRow
            key={row.paymentId}
            row={row}
            isDisabled={isLocked || tickingId === row.paymentId}
            onToggle={(on) => onTick(row, on)}
          />
        ))}
      </ul>
      <span className="text-small text-text-faint">ที่ไม่ติ๊กจะขึ้น ยังไม่ตรวจ ในสรุปของเจ้าของ — ปิดกะได้</span>
    </div>
  );
}
