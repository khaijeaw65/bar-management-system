import type { PurchaseOrderLineInput, ReorderItem, Supplier } from "@bar/contracts";
import { toScaled } from "@/lib/stock/decimal";
import { formatTHB } from "@/lib/utils/format";
import { baseWord, type Tone } from "./labels";
import { isPositiveQty, lineTotal, prefillPrice, qtyInput, sumMoney } from "./money";
import { containersPerPurchase } from "./units";

const ZERO = BigInt(0);
const UNASSIGNED_KEY = "__unassigned__";

export interface ReorderGroup {
  key: string;
  supplier: Supplier | null;
  name: string;
  terms: string;
  rows: ReorderItem[];
  isUnassigned: boolean;
}

/** P-8: supplier header terms line — "เครดิต n วัน" / "เงินสด", plus " · LINE contact" when both lineId & contactName exist. */
export function supplierTerms(supplier: Supplier): string {
  const base = supplier.creditDays > 0 ? `เครดิต ${supplier.creditDays} วัน` : "เงินสด";
  if (supplier.lineId && supplier.contactName) return `${base} · LINE ${supplier.contactName}`;
  return base;
}

/** P-8: one group per active supplier (by Thai name), then ยังไม่มีผู้ขายประจำ for items with no active default supplier. */
export function groupReorderItems(items: readonly ReorderItem[], suppliers: readonly Supplier[]): ReorderGroup[] {
  const activeById = new Map(suppliers.filter((s) => s.isActive).map((s) => [s.id, s]));
  const bySupplier = new Map<string, { supplier: Supplier; rows: ReorderItem[] }>();
  const unassigned: ReorderItem[] = [];

  for (const item of items) {
    const supplier = item.defaultSupplierId ? activeById.get(item.defaultSupplierId) : undefined;
    if (!supplier) {
      unassigned.push(item);
      continue;
    }
    const existing = bySupplier.get(supplier.id);
    if (existing) existing.rows.push(item);
    else bySupplier.set(supplier.id, { supplier, rows: [item] });
  }

  const assigned: ReorderGroup[] = [...bySupplier.values()]
    .sort((left, right) => left.supplier.name.localeCompare(right.supplier.name, "th"))
    .map(({ supplier, rows }) => ({
      key: supplier.id,
      supplier,
      name: supplier.name,
      terms: supplierTerms(supplier),
      rows,
      isUnassigned: false,
    }));

  if (unassigned.length > 0) {
    assigned.push({
      key: UNASSIGNED_KEY,
      supplier: null,
      name: "ยังไม่มีผู้ขายประจำ",
      terms: "ซื้อหน้าร้าน หรือ ตั้งผู้ขาย",
      rows: unassigned,
      isUnassigned: true,
    });
  }
  return assigned;
}

/** P-8: category C has no status badge; otherwise หมด (≤ 0) / ใกล้หมด (≤ threshold) / ปกติ. */
export function reorderStatusBadge(item: ReorderItem): { label: string; tone: Tone } | null {
  if (item.category === "C") return null;
  const qty = toScaled(item.quantityOnHand, 3);
  if (qty === null) return null;
  if (qty <= ZERO) return { label: "หมด", tone: "danger" };
  const threshold = item.lowStockThreshold === null ? null : toScaled(item.lowStockThreshold, 3);
  if (threshold !== null && qty <= threshold) return { label: "ใกล้หมด", tone: "warning" };
  return { label: "ปกติ", tone: "neutral" };
}

/** P-8: "{purchaseUnit} = {containersPerPurchase} {base word}", or null when the item has no purchase unit. */
export function reorderMeta(item: ReorderItem): string | null {
  if (item.purchaseUnit === null) return null;
  const count = containersPerPurchase(item);
  return count === null ? null : `${item.purchaseUnit} = ${count} ${baseWord(item)}`;
}

/** P-8: estimated row price = qty × prefillPrice, or null when averageCost is null or qty is not a number. */
export function reorderRowPrice(item: ReorderItem, qty: string): string | null {
  const unitPrice = prefillPrice(item);
  if (!unitPrice) return null;
  return lineTotal(qty, unitPrice);
}

/** P-8: group header estimated total ("≈ ฿..." or "≈ —" when no counted row has a price). */
export function reorderGroupTotal(
  group: ReorderGroup,
  qtys: Readonly<Record<string, string>>,
  checked: Readonly<Record<string, boolean>>,
): string {
  const prices: string[] = [];
  for (const row of group.rows) {
    if (!group.isUnassigned && !checked[row.inventoryItemId]) continue;
    const price = reorderRowPrice(row, qtys[row.inventoryItemId] ?? row.suggestedQty);
    if (price !== null) prices.push(price);
  }
  return prices.length === 0 ? "≈ —" : `≈ ${formatTHB(sumMoney(prices))}`;
}

/** P-8: n = assigned groups with at least 1 checked row. */
export function countSelectedGroups(
  groups: readonly ReorderGroup[],
  checked: Readonly<Record<string, boolean>>,
): number {
  return groups.filter((group) => !group.isUnassigned && group.rows.some((row) => Boolean(checked[row.inventoryItemId]))).length;
}

/** P-9: collects checked rows of assigned groups in screen order and flags invalid/zero quantities inline. */
export function buildReorderRequest(
  groups: readonly ReorderGroup[],
  qtys: Readonly<Record<string, string>>,
  checked: Readonly<Record<string, boolean>>,
): { lines: PurchaseOrderLineInput[]; errors: Record<string, string> } {
  const lines: PurchaseOrderLineInput[] = [];
  const errors: Record<string, string> = {};

  for (const group of groups) {
    if (group.isUnassigned) continue;
    for (const row of group.rows) {
      if (!checked[row.inventoryItemId]) continue;
      const typed = qtys[row.inventoryItemId] ?? "";
      const normalized = qtyInput(typed);
      if (normalized === null || !isPositiveQty(normalized)) {
        errors[row.inventoryItemId] = "มากกว่า 0";
        continue;
      }
      const unitPrice = prefillPrice(row);
      lines.push({
        inventoryItemId: row.inventoryItemId,
        qtyPurchaseUnits: normalized,
        expectedUnitCost: unitPrice || null,
      });
    }
  }
  return { lines, errors };
}

/** Deterministic fingerprint of the request body so Idempotency-Key stays fixed only across unchanged retries. */
export function reorderBodyKey(lines: readonly PurchaseOrderLineInput[]): string {
  return JSON.stringify(lines);
}
