import type { HandConfirmedItem, ShiftDetail } from "@bar/contracts";
import { formatTHB } from "@/lib/utils/format";

// BRIEF-133 AC 9–10: the closed summary's derived lines.

export function uncheckedRows(detail: Pick<ShiftDetail, "handConfirmed">): HandConfirmedItem[] {
  return detail.handConfirmed.filter((row) => row.checked === null);
}

/** "2 รายการ · ยังไม่ตรวจ 1" (the board's manualSub). */
export function manualSub(detail: ShiftDetail): string {
  const unchecked = detail.summary.manualUnchecked;
  return `${detail.summary.manualCount} รายการ${unchecked > 0 ? ` · ยังไม่ตรวจ ${unchecked}` : ""}`;
}

/** The carried-tables row, or null when the count was not stored (closed before DR-065). */
export function carriedTabsLine(openTabCount: number | null): string | null {
  if (openTabCount === null) return null;
  return openTabCount === 0 ? "ไม่มีบิลค้าง" : `บิลค้าง ${openTabCount} โต๊ะ ยกไปกะถัดไป`;
}

/** The review dialog's warning: every unchecked transfer in one line, or null when none (AC 10). */
export function reviewWarning(detail: Pick<ShiftDetail, "handConfirmed">): string | null {
  const rows = uncheckedRows(detail);
  if (rows.length === 0) return null;
  const listed = rows.map((row) => `${row.tableLabel} ${formatTHB(row.amount)}`).join(", ");
  return `ยังไม่ตรวจ ${rows.length} รายการ (${listed}) — ตรวจทานแล้วรายการนี้ยังคงสถานะ ยังไม่ตรวจ`;
}
