import type { InventoryTransaction, StockListItem } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { historyRow } from "./history-copy";

const jameson: StockListItem = {
  id: "a0000000-0000-4000-8000-000000000001",
  name: "Jameson",
  category: "A",
  unit: "ml",
  containerName: "ขวด",
  containerSize: "700.000",
  quantityOnHand: "1120.000",
  lowStockThreshold: null,
  auto86Enabled: true,
  purchaseUnit: null,
  unitsPerPurchase: null,
  averageCost: "1.5000",
  isActive: true,
  status: "ok",
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  sinceOpen: null,
};

const base: InventoryTransaction = {
  id: "e1000000-0000-4000-8000-000000000002",
  inventoryItemId: jameson.id,
  itemName: "Jameson",
  txType: "adjustment",
  deltaQuantity: "-700.000",
  reason: "spill",
  note: null,
  unitCostSnapshot: "1.5000",
  referenceType: "manual",
  referenceId: null,
  createdBy: { staffId: "b0000000-0000-4000-8000-000000000002", displayName: "Beam" },
  createdAt: "2026-11-08T11:05:00.000Z",
};

describe("history rows (BRIEF-108 P-9)", () => {
  it("a manual adjustment: signed containers, the reason label and its note", () => {
    const row = historyRow({ ...base, note: "ขวดตก" }, jameson);
    expect(row).toMatchObject({ at: "8 พ.ย. 18:05", qty: "−1 ขวด", increase: false, by: "Beam", reference: "แตก / หก · ขวดตก" });
    expect(row.type).toEqual({ label: "ปรับยอด", tone: "warning" });
  });

  it("references by type; opening has none and no author", () => {
    expect(historyRow({ ...base, txType: "usage", referenceType: "order_item" }, jameson).reference).toBe("ออเดอร์");
    expect(historyRow({ ...base, txType: "count", referenceType: "stock_count" }, jameson).reference).toBe("นับสต็อก");
    const opening = historyRow({ ...base, txType: "opening", deltaQuantity: "40.000", referenceType: null, createdBy: null }, jameson);
    expect(opening).toMatchObject({ qty: "+40 ml", increase: true, by: "—", reference: "—", type: { label: "ยอดเริ่มต้น" } });
  });

  it("an archived item (not in the stock list) shows the number without a unit", () => {
    expect(historyRow(base, undefined).qty).toBe("−700");
  });
});
