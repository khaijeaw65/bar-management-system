import type { CurrentShift } from "@bar/contracts";
import { formatTHB } from "@/lib/utils/format";

// CD-19 renderVals() `stp(...)`: position-based step states (AC 10) and the ④ / confirm lines (AC 11, 12).
export type StepNumber = 1 | 2 | 3 | 4;
export type StepState = "current" | "done" | "warn" | "todo";

export interface StepItem {
  n: StepNumber;
  title: string;
  short: string;
  state: StepState;
  sub: string;
}

/** What ③ knows on this page load (P-9); `low` is null while the inventory has not loaded. */
export interface RestockSummary {
  low: number | null;
  ticked: number;
  sent: number;
}

export interface OpenLine {
  key: "unchecked" | "restock" | "tabs";
  text: string;
  goTo: StepNumber | null;
}

export const STEP_TITLES: Record<StepNumber, string> = {
  1: "① ยอดเงินกะนี้",
  2: "② ตรวจโอนที่ยืนยันเอง",
  3: "③ ของใกล้หมด",
  4: "④ สรุป + ปิดกะ",
};

export const FOOT_HINTS: Record<StepNumber, string> = {
  1: "บิลค้างไม่ขวางการปิด",
  2: "ไม่ติ๊กก็ไปต่อได้ — ขึ้น ยังไม่ตรวจ ในสรุปเจ้าของ",
  3: "ไม่ส่งก็ไปต่อได้ — ขั้นสรุปจะเตือน",
  4: "ปิดแล้วสรุปแก้ไม่ได้",
};

export const PREV_STEP: Record<StepNumber, StepNumber> = { 1: 1, 2: 1, 3: 2, 4: 3 };
export const NEXT_STEP: Record<StepNumber, StepNumber> = { 1: 2, 2: 3, 3: 4, 4: 4 };

export function uncheckedRows(current: CurrentShift) {
  return current.handConfirmed.filter((row) => row.checked === null);
}

/** ③ is open (⚠ / a ④ line) when ticks wait to be sent, or low items exist and nothing was sent. */
function restockOpen(restock: RestockSummary): boolean {
  return restock.ticked > 0 || (restock.low !== null && restock.low > 0 && restock.sent === 0);
}

function moneyStep(current: CurrentShift, step: StepNumber): StepItem {
  const tabs = current.openTabs.length;
  const sub = `รวม ${formatTHB(current.summary.total)}${tabs ? ` · บิลค้าง ${tabs} โต๊ะ ยกไปกะถัดไป` : ""}`;
  return { n: 1, title: "ยอดเงินกะนี้", short: "ยอดเงิน", state: step === 1 ? "current" : "done", sub };
}

function manualStep(current: CurrentShift, step: StepNumber): StepItem {
  const base = { n: 2 as const, title: "ตรวจโอนที่ยืนยันเอง", short: "ตรวจโอน" };
  const total = current.handConfirmed.length;
  const unchecked = uncheckedRows(current).length;
  if (step === 2) return { ...base, state: "current", sub: `${total} รายการ · ยังไม่ตรวจ ${unchecked}` };
  if (total === 0) return { ...base, state: step > 2 ? "done" : "todo", sub: "ไม่มีรายการ" };
  if (step < 2) return { ...base, state: "todo", sub: `${total} รายการรอตรวจ` };
  if (unchecked > 0) return { ...base, state: "warn", sub: `ยังไม่ตรวจ ${unchecked} รายการ` };
  return { ...base, state: "done", sub: `ตรวจครบ ${total} รายการ` };
}

function restockStep(restock: RestockSummary, step: StepNumber): StepItem {
  const base = { n: 3 as const, title: "ของใกล้หมด", short: "ของใกล้หมด" };
  if (restock.low === null) return { ...base, state: step === 3 ? "current" : "todo", sub: "ยังโหลดรายการไม่ได้" };
  const atThreshold = `${restock.low} รายการถึงเกณฑ์`;
  if (step === 3) return { ...base, state: "current", sub: atThreshold };
  if (step < 3) return { ...base, state: "todo", sub: restock.low === 0 ? "ไม่มีของถึงเกณฑ์" : atThreshold };
  if (restock.ticked > 0) return { ...base, state: "warn", sub: `ติ๊ก ${restock.ticked} · ยังไม่ส่ง` };
  if (restockOpen(restock)) return { ...base, state: "warn", sub: `ยังไม่ได้ส่ง ${restock.low} รายการ` };
  if (restock.sent > 0) return { ...base, state: "done", sub: `ส่งเข้าต้องสั่ง ${restock.sent} รายการ` };
  return { ...base, state: "done", sub: "ไม่มีของถึงเกณฑ์" };
}

export function stepItems(current: CurrentShift, restock: RestockSummary, step: StepNumber): StepItem[] {
  return [
    moneyStep(current, step),
    manualStep(current, step),
    restockStep(restock, step),
    { n: 4, title: "สรุป + ปิดกะ", short: "ปิดกะ", state: step === 4 ? "current" : "todo", sub: "ตรวจยอดแล้วปิด" },
  ];
}

/** ④ "ยังค้างอยู่ (ไม่ขวางการปิด)" lines; empty = the all-clear copy. */
export function openLines(current: CurrentShift, restock: RestockSummary): OpenLine[] {
  const unchecked = uncheckedRows(current);
  const tabs = current.openTabs.length;
  const lines: OpenLine[] = [];
  if (unchecked.length > 0) {
    const list = unchecked.map((row) => `${row.tableLabel} ${formatTHB(row.amount)}`).join(", ");
    lines.push({ key: "unchecked", text: `ยังไม่ตรวจ ${unchecked.length} รายการ (${list}) — ขึ้นในสรุปของเจ้าของ`, goTo: 2 });
  }
  if (restockOpen(restock)) {
    const text =
      restock.ticked > 0 ? `ติ๊กของ ${restock.ticked} รายการแต่ยังไม่ส่งเข้ารายการต้องสั่ง` : `ของใกล้หมด ${restock.low} รายการยังไม่ได้ส่ง`;
    lines.push({ key: "restock", text, goTo: 3 });
  }
  if (tabs > 0) lines.push({ key: "tabs", text: `บิลค้าง ${tabs} โต๊ะ ยกไปกะถัดไป`, goTo: null });
  return lines;
}

/** The confirm dialog's lines (·10, ·11) — no staff line (P-6). */
export function confirmLines(current: CurrentShift, restock: RestockSummary): string[] {
  const unchecked = uncheckedRows(current).length;
  const tabs = current.openTabs.length;
  return [
    ...(unchecked ? [`ยังไม่ตรวจ ${unchecked} รายการ — ขึ้นสถานะ ยังไม่ตรวจ ในสรุปของเจ้าของ`] : []),
    ...(tabs ? [`บิลค้าง ${tabs} โต๊ะ ยกไปกะถัดไป`] : []),
    ...(restock.ticked ? [`ติ๊ก ${restock.ticked} รายการแต่ยังไม่ได้ส่งเข้ารายการต้องสั่ง — กลับไปกดส่งก่อน หรือปิดโดยไม่ส่ง`] : []),
    ...(restock.sent ? [`ส่งเข้ารายการต้องสั่งแล้ว ${restock.sent} รายการ`] : []),
  ];
}

/** ④ left column (`sumLines`) without the staff check-out row (P-6). */
export function summaryLines(current: CurrentShift, restock: RestockSummary): Array<{ label: string; value: string; alert: boolean }> {
  const { summary } = current;
  const unchecked = uncheckedRows(current).length;
  return [
    { label: "โอน (ตรวจสลิปแล้ว)", value: formatTHB(summary.transferVerified), alert: false },
    { label: "โอน (ยืนยันเอง)", value: formatTHB(summary.transferManual), alert: false },
    { label: "เงินสด", value: formatTHB(summary.cash), alert: false },
    { label: "รวมทั้งกะ", value: formatTHB(summary.total), alert: false },
    { label: "ยังไม่ตรวจ", value: `${unchecked} รายการ`, alert: unchecked > 0 },
    { label: "บิลค้างยกไป", value: `${current.openTabs.length} โต๊ะ`, alert: false },
    { label: "ส่งเข้าต้องสั่ง", value: `${restock.sent} รายการ`, alert: false },
  ];
}
