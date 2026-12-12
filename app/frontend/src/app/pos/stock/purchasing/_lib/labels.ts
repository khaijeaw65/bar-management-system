import type { InventoryUnit, PurchaseOrderStatus, Receipt, ReceiptPaymentMethod } from "@bar/contracts";
import { UNIT_WORDS } from "@/lib/stock/quantity";
import { formatShortDate } from "@/lib/utils/business-date";
import { bangkokDateOf, daysBetween } from "./dates";

// The words every purchasing screen shares (P-4, P-5, P-8, P-11). Status is never colour only: each tone has a word.
export type Tone = "neutral" | "accent" | "success" | "warning" | "danger" | "muted";

interface UnitShape {
  purchaseUnit: string | null;
  containerName: string | null;
  unit: InventoryUnit;
}

/** P-5: what one ordered / received unit is called — ลัง, else ขวด, else the base word. */
export function unitLabel(line: UnitShape): string {
  return line.purchaseUnit ?? line.containerName ?? UNIT_WORDS[line.unit];
}

/** P-5: what the stock is counted in — ขวด, else the base word. */
export function baseWord(line: Pick<UnitShape, "containerName" | "unit">): string {
  return line.containerName ?? UNIT_WORDS[line.unit];
}

export const PO_STATUS: Record<PurchaseOrderStatus, { label: string; tone: Tone }> = {
  draft: { label: "ร่าง", tone: "neutral" },
  sent: { label: "ส่งแล้ว", tone: "accent" },
  received: { label: "รับแล้ว", tone: "success" },
  closed_short: { label: "รับแล้ว · ขาด", tone: "warning" },
  cancelled: { label: "ยกเลิก", tone: "muted" },
};

export const METHOD_LABELS: Record<ReceiptPaymentMethod, string> = { transfer: "โอน / PromptPay", cash: "เงินสด" };

/** P-11: the row's การจ่าย badge and the line under it. */
export function paymentView(receipt: Receipt, today: string): { label: string; tone: Tone; sub: string } {
  if (receipt.cancelledAt !== null) {
    return { label: "ยกเลิก", tone: "muted", sub: `ยกเลิก ${formatShortDate(bangkokDateOf(receipt.cancelledAt))}` };
  }
  if (receipt.paid) {
    const when = receipt.paidAt === null ? "" : ` · ${formatShortDate(bangkokDateOf(receipt.paidAt))}`;
    return { label: "จ่ายแล้ว", tone: "success", sub: `${METHOD_LABELS[receipt.paymentMethod]}${when}` };
  }
  const due = receipt.dueDate === null ? "—" : formatShortDate(receipt.dueDate);
  if (receipt.dueDate !== null && receipt.dueDate < today) {
    return { label: `เลยกำหนด ${daysBetween(receipt.dueDate, today)} วัน`, tone: "danger", sub: `ครบกำหนด ${due}` };
  }
  return { label: "ค้างจ่าย", tone: "warning", sub: `ครบกำหนด ${due}` };
}

/** P-11: a receipt is named by its PO number, or "ซื้อหน้าร้าน {date}". */
export function receiptLabel(receipt: Pick<Receipt, "po" | "receivedAt">): string {
  return receipt.po ? receipt.po.poNo : `ซื้อหน้าร้าน ${formatShortDate(bangkokDateOf(receipt.receivedAt))}`;
}
