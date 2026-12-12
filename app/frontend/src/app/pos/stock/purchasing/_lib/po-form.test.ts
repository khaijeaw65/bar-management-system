import type { InventoryItem } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { stockSeed } from "@/mocks/inventory";
import { checkPo, EMPTY_PO, lineFromItem } from "./po-form";

const item = (name: string): InventoryItem => {
  const found = stockSeed.find((entry) => entry.name === name);
  if (!found) throw new Error(`no seed item ${name}`);
  return found;
};

describe("PO form (P-5)", () => {
  it("picked items start at qty 1 with the average-cost prefill; the body keeps the shown order", () => {
    const jameson = lineFromItem(item("Jameson"));
    const gin = { ...lineFromItem(item("Gin")), qty: "2" };
    expect([jameson.price, gin.price]).toEqual(["1050.00", "700.00"]);
    const check = checkPo({ supplierId: "s1", note: "  ", lines: [jameson, gin] });
    expect(check.body).toEqual({
      supplierId: "s1",
      note: null,
      lines: [
        { inventoryItemId: jameson.inventoryItemId, qtyPurchaseUnits: "1", expectedUnitCost: "1050.00" },
        { inventoryItemId: gin.inventoryItemId, qtyPurchaseUnits: "2", expectedUnitCost: "700.00" },
      ],
    });
  });

  it("no supplier, no line, qty 0: the inline texts and the Alert line, no body", () => {
    expect(checkPo(EMPTY_PO)).toMatchObject({ body: null, supplier: "เลือกผู้ขาย", lines: "เพิ่มอย่างน้อย 1 รายการ", alert: [] });
    const zero = { ...lineFromItem(item("Jameson")), qty: "0" };
    const check = checkPo({ supplierId: "s1", note: "", lines: [zero] });
    expect(check.body).toBeNull();
    expect(check.qty[zero.inventoryItemId]).toBe("มากกว่า 0");
    expect(check.alert).toEqual(["จำนวน Jameson ต้องมากกว่า 0 (หรือลบบรรทัดนี้)"]);
  });

  it("an empty price is allowed (null); a bad one is not", () => {
    const line = { ...lineFromItem(item("Syrup")), price: "" };
    expect(checkPo({ supplierId: "s1", note: "", lines: [line] }).body?.lines[0]?.expectedUnitCost).toBeNull();
    expect(checkPo({ supplierId: "s1", note: "", lines: [{ ...line, price: "1.234" }] }).body).toBeNull();
  });
});
