import type { CreatePurchaseOrder, InventoryUnit, PurchaseOrder, StockListItem } from "@bar/contracts";
import { isPositiveQty, moneyInput, prefillPrice, qtyInput, trimQty } from "./money";

// P-5: the editor's draft as typed, its client checks and the request body (lines in the order shown — DR-049).
export interface PoLineDraft {
  inventoryItemId: string;
  name: string;
  unit: InventoryUnit;
  containerName: string | null;
  containerSize: string | null;
  purchaseUnit: string | null;
  unitsPerPurchase: string | null;
  qty: string;
  price: string;
}

export interface PoDraft {
  supplierId: string | null;
  note: string;
  lines: PoLineDraft[];
}

export const EMPTY_PO: PoDraft = { supplierId: null, note: "", lines: [] };

export function draftFromPo(po: PurchaseOrder): PoDraft {
  return {
    supplierId: po.supplierId,
    note: po.note ?? "",
    lines: po.lines.map((line) => ({
      inventoryItemId: line.inventoryItemId,
      name: line.itemName,
      unit: line.unit,
      containerName: line.containerName,
      containerSize: line.containerSize,
      purchaseUnit: line.purchaseUnit,
      unitsPerPurchase: line.unitsPerPurchase,
      qty: trimQty(line.qtyPurchaseUnits),
      price: line.expectedUnitCost ?? "",
    })),
  };
}

/** A picked stock item becomes a line: qty 1, price prefilled from the average cost (P-5). */
type PickedItem = Pick<StockListItem, "id" | "name" | "unit" | "containerName" | "containerSize" | "purchaseUnit" | "unitsPerPurchase"> & {
  averageCost?: string | null;
};

export function lineFromItem(item: PickedItem): PoLineDraft {
  return {
    inventoryItemId: item.id,
    name: item.name,
    unit: item.unit,
    containerName: item.containerName,
    containerSize: item.containerSize,
    purchaseUnit: item.purchaseUnit,
    unitsPerPurchase: item.unitsPerPurchase,
    qty: "1",
    price: prefillPrice(item),
  };
}

export interface PoCheck {
  body: CreatePurchaseOrder | null;
  supplier: string | null;
  lines: string | null;
  qty: Record<string, string>;
  price: Record<string, string>;
  /** The Alert's lines (board `PE.invalid`), one per line error. */
  alert: string[];
}

export function checkPo(draft: PoDraft): PoCheck {
  const qty: Record<string, string> = {};
  const price: Record<string, string> = {};
  const alert: string[] = [];
  const inputs: CreatePurchaseOrder["lines"] = [];
  for (const line of draft.lines) {
    const typedQty = qtyInput(line.qty);
    const typedPrice = line.price.trim() === "" ? null : moneyInput(line.price);
    const qtyOk = typedQty !== null && isPositiveQty(typedQty);
    const priceOk = line.price.trim() === "" || typedPrice !== null;
    if (!qtyOk) {
      qty[line.inventoryItemId] = "มากกว่า 0";
      alert.push(`จำนวน ${line.name} ต้องมากกว่า 0 (หรือลบบรรทัดนี้)`);
    }
    if (!priceOk) {
      price[line.inventoryItemId] = "ราคาไม่ถูกต้อง";
      alert.push(`ราคา ${line.name} ไม่ถูกต้อง`);
    }
    if (qtyOk && priceOk) inputs.push({ inventoryItemId: line.inventoryItemId, qtyPurchaseUnits: typedQty, expectedUnitCost: typedPrice });
  }
  const supplier = draft.supplierId === null ? "เลือกผู้ขาย" : null;
  const lines = draft.lines.length === 0 ? "เพิ่มอย่างน้อย 1 รายการ" : null;
  if (draft.supplierId === null || lines !== null || alert.length > 0) return { body: null, supplier, lines, qty, price, alert };
  const body: CreatePurchaseOrder = {
    supplierId: draft.supplierId,
    note: draft.note.trim() === "" ? null : draft.note.trim(),
    lines: inputs,
  };
  return { body, supplier, lines, qty, price, alert };
}
