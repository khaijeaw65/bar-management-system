import type { ExpenseRow, ExpenseSource } from "@bar/contracts";

// ui.md Messages & strings: one label per source; board SRC tones (Screen.dc.html:204).
export const SOURCE_LABELS: Record<ExpenseSource, string> = {
  manual: "บันทึกเอง",
  recurring: "ประจำ",
  receipt: "ใบรับของ",
  event: "อีเวนต์",
  payroll: "ค่าแรง",
};

export const SOURCE_TONES: Record<ExpenseSource, "default" | "accent" | "success"> = {
  manual: "default",
  recurring: "accent",
  receipt: "default",
  event: "accent",
  payroll: "success",
};

export const SOURCES: readonly ExpenseSource[] = ["manual", "recurring", "receipt", "event", "payroll"];

/** P-4: the row title is the label; a manual row without a note shows its category name. */
export const rowTitle = (row: ExpenseRow) => row.label ?? row.categoryName;

/** Board: a deleted category reads "{ชื่อ} (ลบแล้ว)". */
export const categoryLabel = (row: ExpenseRow) => (row.categoryDeleted ? `${row.categoryName} (ลบแล้ว)` : row.categoryName);
