import type { RecurringExpense, RecurringExpenseStatus } from "@bar/contracts";
import { formatMonth, shiftMonth } from "../../_lib/months";

// P-9: badge and filter come from the API status.
export const STATUS_LABELS: Record<RecurringExpenseStatus, string> = { active: "ใช้อยู่", upcoming: "เริ่มเดือนหน้า", ended: "สิ้นสุดแล้ว" };
export const STATUS_TONES: Record<RecurringExpenseStatus, "success" | "accent" | "default"> = { active: "success", upcoming: "accent", ended: "default" };

export type RecurringFilter = "open" | "ended";
export const FILTERS: ReadonlyArray<{ key: RecurringFilter; label: string }> = [
  { key: "open", label: "ใช้อยู่ + เริ่มเร็วๆ นี้" },
  { key: "ended", label: "สิ้นสุดแล้ว" },
];

export const inFilter = (row: RecurringExpense, filter: RecurringFilter) => (filter === "ended" ? row.status === "ended" : row.status !== "ended");

/** "ม.ค. 2569 → ไม่มีกำหนด" · "ม.ค. 2569 → ธ.ค. 2569" (board RC span). */
export function spanText(row: RecurringExpense): string {
  const until = row.activeUntil === null ? "ไม่มีกำหนด" : formatMonth(row.activeUntil.slice(0, 7));
  return `${formatMonth(row.activeFrom.slice(0, 7))} → ${until}`;
}

/** Under the span of an ended template: the first month it no longer counts (board "ไม่นับตั้งแต่ ก.ค. 2569"). */
export function endedNote(row: RecurringExpense): string | null {
  return row.activeUntil === null ? null : `ไม่นับตั้งแต่ ${formatMonth(shiftMonth(row.activeUntil.slice(0, 7), 1))}`;
}
