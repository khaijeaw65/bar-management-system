import type { Receipt } from "@bar/contracts";
import { formatShortDate } from "@/lib/utils/business-date";
import { formatTHB } from "@/lib/utils/format";
import { baseWord, METHOD_LABELS, unitLabel } from "./labels";
import { isPositiveQty, moneyInput, multiplyQty, qtyInput } from "./money";
import { draftTotal, receiveFlag, type ReceiptDraft, type ReceiveLine } from "./receipt-form";
import { containersPerPurchase } from "./units";

// P-8 effect box (simplified, P-12: no average-cost projection) and P-9 Toasts.
const shortCount = (draft: ReceiptDraft) =>
  draft.lines.filter((line): line is ReceiveLine => line.kind === "po").filter((line) => receiveFlag(line)?.kind === "short").length;

const closing = (poNo: string, short: number) => (short > 0 ? `${poNo} ปิด · ขาด ${short} รายการ` : `${poNo} ปิด`);

/** Containers received (DR-054 A): got × containers per purchase unit; no purchase unit → got as typed. */
function receivedCount(got: string, line: ReceiveLine): string {
  const per = containersPerPurchase(line);
  return per === null ? got : (multiplyQty(got, per) ?? got);
}

export function effectLines(draft: ReceiptDraft, poNo: string | null): string[] {
  const out: string[] = [];
  for (const line of draft.lines) {
    if (line.kind === "po") {
      const got = qtyInput(line.got);
      if (got && isPositiveQty(got)) out.push(`${line.name} +${receivedCount(got, line)} ${baseWord(line)}`);
    } else if (line.pick === "expense") {
      const total = moneyInput(line.total);
      if (line.description.trim() && total) out.push(`${line.description.trim()} ${formatTHB(total)} → ค่าใช้จ่าย`);
    } else if (line.pick && qtyInput(line.qty)) {
      out.push(`${line.pick.name} +${qtyInput(line.qty)} ${unitLabel(line.pick)}`);
    }
  }
  if (poNo) out.push(shortCount(draft) > 0 ? `${closing(poNo, shortCount(draft))} (ไม่ตามต่อ)` : closing(poNo, 0));
  else if (draft.paid) out.push(`จ่ายแล้ว · ${METHOD_LABELS[draft.method]} ${formatTHB(draftTotal(draft))}`);
  else out.push(`ค้างจ่าย ครบกำหนด ${draft.due ? formatShortDate(draft.due) : "—"}`);
  return out;
}

export function savedToast(receipt: Receipt, draft: ReceiptDraft, poNo: string | null): { title: string; description: string } {
  const total = formatTHB(receipt.total);
  if (poNo) {
    const due = receipt.dueDate ? ` ครบกำหนด ${formatShortDate(receipt.dueDate)}` : "";
    return { title: `รับของแล้ว · ${closing(poNo, shortCount(draft))}`, description: receipt.paid ? `จ่ายแล้ว ${total}` : `ค้างจ่าย ${total}${due}` };
  }
  return { title: "บันทึกซื้อหน้าร้านแล้ว", description: `${total} · ${receipt.paid ? `จ่ายแล้ว ${METHOD_LABELS[receipt.paymentMethod]}` : "ค้างจ่าย"}` };
}
