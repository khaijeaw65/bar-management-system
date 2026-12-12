import type { PurchaseOrder } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/utils/business-date";
import { effectLines } from "./receipt-copy";
import { receiveDraft, type ReceiveLine } from "./receipt-form";

// BRIEF-110 AC 5: the receive effect counts containers (DR-054 A), not stored base units.
const line = (overrides: Partial<PurchaseOrder["lines"][number]>): PurchaseOrder["lines"][number] => ({
  id: "l1",
  inventoryItemId: "i1",
  itemName: "Jameson",
  unit: "ml",
  containerName: "ขวด",
  containerSize: "700.000",
  purchaseUnit: "ลัง",
  unitsPerPurchase: "8400.000",
  qtyPurchaseUnits: "1.000",
  expectedUnitCost: "9360.00",
  lineTotal: "9360.00",
  ...overrides,
});

const po = (lines: PurchaseOrder["lines"]): PurchaseOrder => ({
  id: "b0000000-0000-4000-8000-000000000013",
  poNo: "PO-0011",
  supplierId: "b0000000-0000-4000-8000-000000000001",
  supplierName: "เจริญผล ลิคเคอร์",
  status: "sent",
  sentAt: "2026-12-10T03:00:00.000Z",
  note: null,
  expectedTotal: "9360.00",
  createdAt: "2026-12-10T03:00:00.000Z",
  updatedAt: "2026-12-10T03:00:00.000Z",
  lines,
});

describe("receive effect lines (AC 5)", () => {
  it("1 ลัง of 8400 ml in ขวด 700 reads +12 ขวด", () => {
    const draft = receiveDraft(po([line({})]), 0, "2026-12-12", addDays);
    expect(effectLines(draft, "PO-0011")[0]).toBe("Jameson +12 ขวด");
  });

  it("2 ลัง received reads +24 ขวด", () => {
    const draft = receiveDraft(po([line({})]), 0, "2026-12-12", addDays);
    const first = draft.lines[0] as ReceiveLine;
    draft.lines[0] = { ...first, got: "2" };
    expect(effectLines(draft, "PO-0011")[0]).toBe("Jameson +24 ขวด");
  });

  it("a line without a purchase unit shows the typed count", () => {
    const draft = receiveDraft(po([line({ itemName: "Syrup", purchaseUnit: null, unitsPerPurchase: null, containerName: null, containerSize: null, unit: "piece" })]), 0, "2026-12-12", addDays);
    expect(effectLines(draft, "PO-0011")[0]).toBe("Syrup +1 ชิ้น");
  });
});
