import type { CreateReceipt, InventoryUnit, PurchaseOrder, ReceiptLineInput, ReceiptPaymentMethod } from "@bar/contracts";
import { compareQty, isPositiveQty, lineTotal, moneyInput, qtyInput, subtractQty, sumMoney, trimQty } from "./money";

// P-8: one form, two modes. Receive lines are the PO's lines (none added); a cash buy starts with one empty line.
export interface ItemInfo {
  inventoryItemId: string;
  name: string;
  unit: InventoryUnit;
  containerName: string | null;
  containerSize: string | null;
  purchaseUnit: string | null;
  unitsPerPurchase: string | null;
}

export interface ReceiveLine extends ItemInfo {
  kind: "po";
  key: string;
  ordered: string;
  expected: string | null;
  got: string;
  price: string;
}

export interface CashLine {
  kind: "cash";
  key: string;
  /** null = not picked yet; "expense" = ค่าใช้จ่าย (ไม่นับสต็อก). */
  pick: ItemInfo | "expense" | null;
  qty: string;
  description: string;
  total: string;
}

export type FormLine = ReceiveLine | CashLine;

export interface ReceiptDraft {
  poId: string | null;
  supplierId: string | null;
  lines: FormLine[];
  paid: boolean;
  method: ReceiptPaymentMethod;
  due: string | null;
  photoKey: string | null;
}

export type LineErrors = Partial<Record<"got" | "price" | "qty" | "description" | "pick", string>>;

/** creditDays null = the supplier is not in the active list (archived): start unpaid with no date, the manager picks one. */
export function receiveDraft(po: PurchaseOrder, creditDays: number | null, today: string, addDays: (date: string, days: number) => string): ReceiptDraft {
  return {
    poId: po.id,
    supplierId: null,
    lines: po.lines.map((line) => ({
      kind: "po",
      key: line.id,
      inventoryItemId: line.inventoryItemId,
      name: line.itemName,
      unit: line.unit,
      containerName: line.containerName,
      containerSize: line.containerSize,
      purchaseUnit: line.purchaseUnit,
      unitsPerPurchase: line.unitsPerPurchase,
      ordered: trimQty(line.qtyPurchaseUnits),
      expected: line.expectedUnitCost,
      got: trimQty(line.qtyPurchaseUnits),
      price: line.expectedUnitCost ?? "",
    })),
    paid: creditDays === 0,
    method: "transfer",
    due: creditDays !== null && creditDays > 0 ? addDays(today, creditDays) : null,
    photoKey: null,
  };
}

export const emptyCashLine = (key: string): CashLine => ({ kind: "cash", key, pick: null, qty: "", description: "", total: "" });

export function cashDraft(key: string): ReceiptDraft {
  return { poId: null, supplierId: null, lines: [emptyCashLine(key)], paid: true, method: "cash", due: null, photoKey: null };
}

/** A receive line's total (qty × price), a cash line's typed total; null when not computable. */
export function totalOf(line: FormLine): string | null {
  if (line.kind === "po") return lineTotal(line.got, line.price);
  return moneyInput(line.total);
}

export const draftTotal = (draft: ReceiptDraft) =>
  sumMoney(draft.lines.flatMap((line) => (line.kind === "po" && !isPositiveQty(line.got) ? [] : [totalOf(line) ?? "0.00"])));

/** P-8 flag: ครบ / ขาด n / เกินที่สั่ง n (in the line's unit), or null while got is not a number. */
export function receiveFlag(line: ReceiveLine): { kind: "full" | "short" | "over"; diff: string } | null {
  const order = compareQty(line.got, line.ordered);
  if (order === null) return null;
  if (order === 0) return { kind: "full", diff: "0" };
  const diff = order < 0 ? subtractQty(line.ordered, line.got) : subtractQty(line.got, line.ordered);
  return { kind: order < 0 ? "short" : "over", diff: diff ?? "0" };
}

function receiveLineCheck(line: ReceiveLine): { errors: LineErrors; input: ReceiptLineInput | null } {
  const got = qtyInput(line.got);
  if (line.got.trim() === "" || got === null) return { errors: { got: "ใส่จำนวน" }, input: null };
  if (!isPositiveQty(got)) return { errors: {}, input: null };
  const total = lineTotal(got, line.price);
  if (line.price.trim() === "" || moneyInput(line.price) === null || total === null) return { errors: { price: "ใส่ราคา" }, input: null };
  return { errors: {}, input: { inventoryItemId: line.inventoryItemId, description: null, qtyPurchaseUnits: got, lineTotal: total } };
}

function cashLineCheck(line: CashLine): { errors: LineErrors; input: ReceiptLineInput | null } {
  if (line.pick === null) return { errors: { pick: "เลือกรายการ" }, input: null };
  const errors: LineErrors = {};
  const total = moneyInput(line.total);
  if (line.total.trim() === "" || total === null) errors.price = "ใส่ราคา";
  if (line.pick === "expense") {
    if (line.description.trim() === "") errors.description = "กรุณากรอกรายละเอียด";
    if (Object.keys(errors).length > 0 || total === null) return { errors, input: null };
    return { errors, input: { inventoryItemId: null, description: line.description.trim(), qtyPurchaseUnits: null, lineTotal: total } };
  }
  const qty = qtyInput(line.qty);
  if (qty === null || !isPositiveQty(qty)) errors.qty = "มากกว่า 0";
  if (Object.keys(errors).length > 0 || total === null || qty === null) return { errors, input: null };
  return { errors, input: { inventoryItemId: line.pick.inventoryItemId, description: null, qtyPurchaseUnits: qty, lineTotal: total } };
}

export interface ReceiptCheck {
  body: Omit<CreateReceipt, "clientKey"> | null;
  lines: Record<string, LineErrors>;
  due: string | null;
  form: string | null;
  count: number;
}

export function checkReceipt(draft: ReceiptDraft): ReceiptCheck {
  const lines: Record<string, LineErrors> = {};
  const inputs: ReceiptLineInput[] = [];
  let count = 0;
  for (const line of draft.lines) {
    const result = line.kind === "po" ? receiveLineCheck(line) : cashLineCheck(line);
    lines[line.key] = result.errors;
    count += Object.keys(result.errors).length;
    if (result.input) inputs.push(result.input);
  }
  const due = !draft.paid && draft.due === null ? "เลือกวันที่" : null;
  const form = count === 0 && inputs.length === 0 ? "ต้องได้รับอย่างน้อย 1 รายการ" : null;
  count += (due ? 1 : 0) + (form ? 1 : 0);
  if (count > 0) return { body: null, lines, due, form, count };
  return {
    body: {
      source: draft.poId ? "po" : "cash_buy",
      poId: draft.poId,
      supplierId: draft.poId ? null : draft.supplierId,
      lines: inputs,
      paymentMethod: draft.method,
      paid: draft.paid,
      dueDate: draft.paid ? null : draft.due,
      photoKey: draft.photoKey,
    },
    lines,
    due,
    form,
    count,
  };
}
