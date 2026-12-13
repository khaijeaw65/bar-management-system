import type { CurrentShift } from "@bar/contracts";
import { Alert } from "@heroui/react";
import { CircleCheck } from "lucide-react";
import { formatInstantClock } from "@/lib/utils/business-date";
import { formatTHB } from "@/lib/utils/format";
import { uncheckedRows } from "../_lib/steps";
import { InfoLine } from "./InfoLine";
import { MoneyTile } from "./MoneyTile";

// ① money by confirmation method + the open tabs carried to the next shift (AC 7). Tab staff / amount: not in the API (P-6).
export function StepMoney({ current }: Readonly<{ current: CurrentShift }>) {
  const { summary, openTabs } = current;
  const unchecked = uncheckedRows(current).length;
  const manualNote = `${summary.manualCount} รายการ${unchecked ? ` · ยังไม่ตรวจ ${unchecked}` : ""}`;
  return (
    <div className="flex flex-col gap-3.5">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        <MoneyTile label="โอน (ตรวจสลิปแล้ว)" value={formatTHB(summary.transferVerified)} note={null} />
        <MoneyTile label="โอน (ยืนยันเอง)" value={formatTHB(summary.transferManual)} note={manualNote} tone={unchecked ? "alert" : "neutral"} />
        <MoneyTile label="เงินสด (ยอดรวมเท่านั้น)" value={formatTHB(summary.cash)} note={null} />
        <MoneyTile label="รวมทั้งกะ" value={formatTHB(summary.total)} note={`${formatInstantClock(current.shift.windowStart)} → ตอนนี้`} />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-label text-text-muted">บิลค้าง — ยกไปกะถัดไป ไม่ขวางการปิด</span>
        {openTabs.length === 0 ? (
          <InfoLine icon={CircleCheck} text="ไม่มีบิลค้าง — ทุกโต๊ะปิดแล้ว" />
        ) : (
          <>
            <Alert status="warning">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{`ยังมีบิลค้าง ${openTabs.length} โต๊ะ`}</Alert.Title>
                <Alert.Description>ปิดกะได้ — บิลยกไปกะถัดไป ลูกค้าจ่ายแล้วนับเข้ากะที่รับเงิน</Alert.Description>
              </Alert.Content>
            </Alert>
            <ul aria-label="บิลค้าง" className="overflow-hidden rounded-btn border border-line">
              {openTabs.map((tab) => (
                <li key={tab.visitId} className="flex items-center gap-3 border-b border-line-hairline px-3.5 py-2.5 last:border-b-0">
                  <b className="w-13 shrink-0">{tab.tableLabel}</b>
                  <span className="min-w-0 truncate text-small text-text-faint">{`เปิด ${formatInstantClock(tab.openedAt)}`}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
