import type { ReorderItem, Supplier } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import {
  buildReorderRequest,
  countSelectedGroups,
  groupReorderItems,
  reorderBodyKey,
  reorderGroupTotal,
  reorderMeta,
  reorderRowPrice,
  reorderStatusBadge,
  supplierTerms,
} from "./reorder";

const SUP_1 = "b0000000-0000-4000-8000-000000000001";
const SUP_2 = "b0000000-0000-4000-8000-000000000002";
const ITEM_1 = "a0000000-0000-4000-8000-000000000001";
const ITEM_2 = "a0000000-0000-4000-8000-000000000002";
const ITEM_3 = "a0000000-0000-4000-8000-000000000003";

const suppliers: Supplier[] = [
  {
    id: SUP_2,
    name: "ช้างทอง ดิสทริบิวชั่น",
    contactName: "คุณนก",
    phone: null,
    lineId: null,
    creditDays: 0,
    note: null,
    isActive: true,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  {
    id: SUP_1,
    name: "เจริญผล ลิคเคอร์",
    contactName: "คุณเอ็ม",
    phone: null,
    lineId: "@charoen",
    creditDays: 30,
    note: null,
    isActive: true,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
];

const jameson: ReorderItem = {
  inventoryItemId: ITEM_1,
  name: "Jameson",
  category: "A",
  unit: "ml",
  containerName: "ขวด",
  containerSize: "700.000",
  purchaseUnit: "ลัง",
  unitsPerPurchase: "8400.000",
  quantityOnHand: "1120.000",
  lowStockThreshold: "1400.000",
  averageCost: "1.5000",
  defaultSupplierId: SUP_1,
  reason: "threshold",
  request: null,
  suggestedQty: "1.000",
};

const syrup: ReorderItem = {
  inventoryItemId: ITEM_2,
  name: "Syrup",
  category: "B",
  unit: "ml",
  containerName: null,
  containerSize: null,
  purchaseUnit: null,
  unitsPerPurchase: null,
  quantityOnHand: "450.000",
  lowStockThreshold: "200.000",
  averageCost: null,
  defaultSupplierId: SUP_2,
  reason: "request",
  request: { requestedAt: "2026-12-11T03:00:00.000Z", requestedByName: "ต้น", note: "เหลือขวดเดียว" },
  suggestedQty: "1.000",
};

const gin: ReorderItem = {
  inventoryItemId: ITEM_3,
  name: "Gin",
  category: "A",
  unit: "ml",
  containerName: "ขวด",
  containerSize: "700.000",
  purchaseUnit: null,
  unitsPerPurchase: null,
  quantityOnHand: "0.000",
  lowStockThreshold: "700.000",
  averageCost: "1.0000",
  defaultSupplierId: null,
  reason: "threshold",
  request: null,
  suggestedQty: "2.000",
};

describe("reorder helpers (BRIEF-113 P-8, P-9)", () => {
  it("formats supplier terms, groups by supplier name with unassigned last, and computes meta/badges", () => {
    expect(supplierTerms(suppliers[1]!)).toBe("เครดิต 30 วัน · LINE คุณเอ็ม");
    expect(supplierTerms(suppliers[0]!)).toBe("เงินสด");

    const groups = groupReorderItems([syrup, gin, jameson], suppliers);
    expect(groups.map((g) => g.name)).toEqual(["เจริญผล ลิคเคอร์", "ช้างทอง ดิสทริบิวชั่น", "ยังไม่มีผู้ขายประจำ"]);
    expect(groups[2]?.isUnassigned).toBe(true);

    expect(reorderMeta(jameson)).toBe("ลัง = 12 ขวด");
    expect(reorderMeta(gin)).toBeNull();

    expect(reorderStatusBadge(jameson)).toEqual({ label: "ใกล้หมด", tone: "warning" });
    expect(reorderStatusBadge(syrup)).toEqual({ label: "ปกติ", tone: "neutral" });
    expect(reorderStatusBadge(gin)).toEqual({ label: "หมด", tone: "danger" });
    expect(reorderStatusBadge({ ...gin, category: "C" })).toBeNull();
  });

  it("computes row prices, group totals, selected group count, and validates request lines", () => {
    const groups = groupReorderItems([jameson, syrup, gin], suppliers);
    const qtys = { [ITEM_1]: "2", [ITEM_2]: "1", [ITEM_3]: "2" };
    const checked = { [ITEM_1]: true, [ITEM_2]: true, [ITEM_3]: false };

    expect(reorderRowPrice(jameson, "2")).toBe("25200.00");
    expect(reorderRowPrice(syrup, "1")).toBeNull();
    expect(reorderGroupTotal(groups[0]!, qtys, checked)).toBe("≈ ฿25,200.00");
    expect(reorderGroupTotal(groups[1]!, qtys, checked)).toBe("≈ —");
    expect(reorderGroupTotal(groups[2]!, qtys, checked)).toBe("≈ ฿1,400.00");

    expect(countSelectedGroups(groups, checked)).toBe(2);
    expect(countSelectedGroups(groups, { [ITEM_1]: true, [ITEM_2]: false })).toBe(1);

    const built = buildReorderRequest(groups, qtys, checked);
    expect(built.errors).toEqual({});
    expect(built.lines).toEqual([
      { inventoryItemId: ITEM_1, qtyPurchaseUnits: "2", expectedUnitCost: "12600.00" },
      { inventoryItemId: ITEM_2, qtyPurchaseUnits: "1", expectedUnitCost: null },
    ]);

    const bad = buildReorderRequest(groups, { ...qtys, [ITEM_1]: "0" }, checked);
    expect(bad.errors).toEqual({ [ITEM_1]: "มากกว่า 0" });

    expect(reorderBodyKey(built.lines)).not.toBe(
      reorderBodyKey([{ inventoryItemId: ITEM_1, qtyPurchaseUnits: "1", expectedUnitCost: "12600.00" }]),
    );
  });
});
