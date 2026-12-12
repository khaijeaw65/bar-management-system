import type { StockOverrideRow } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { overrideView } from "./override-copy";

const base: StockOverrideRow = {
  id: "f0000000-0000-4000-8000-000000000001",
  inventoryItemId: "a0000000-0000-4000-8000-000000000002",
  itemName: "Gin",
  unit: "ml",
  containerName: "ขวด",
  containerSize: "700.000",
  menuItemId: "44444444-4444-4444-8444-444444444444",
  staff: { staffId: "b0000000-0000-4000-8000-000000000002", displayName: "Beam" },
  createdAt: "2026-11-08T11:05:00.000Z",
  systemQty: "-20.000",
  claimedQty: "300.000",
  status: "unmet",
  unmetQty: "3800.000",
  unmetValue: "456.00",
  resolvedByType: "count",
  resolvedAt: "2026-11-09T07:00:00.000Z",
  clearedAt: null,
  checkedBy: null,
  checkedAt: null,
  checkNote: null,
};

describe("override rows and dialog (BRIEF-108 P-4, P-5)", () => {
  it("an unmet claim: system → claim in the stock display, the result with ขาด and ฿", () => {
    const view = overrideView(base);
    expect(view.when).toBe("8 พ.ย. 18:05");
    expect(view.claim).toBe("−20 ml → อีก 0 ขวด + 300 ml");
    expect(view.badge).toEqual({ tone: "danger", label: "ไม่ตรง" });
    expect(view.result).toBe("นับสต็อก 9 พ.ย. · ขาด 3,800 ml · ฿456.00 (รวมในของหาย)");
    expect(view.dialogBody).toBe("Beam บอกว่ายังมี 0 ขวด + 300 ml · ขาด 3,800 ml (฿456.00) ยังนับรวมใน ของหาย");
    expect(view.checked).toBeNull();
  });

  it("an open claim without a qty and an unknown name", () => {
    const view = overrideView({
      ...base,
      staff: { staffId: base.staff.staffId, displayName: null },
      claimedQty: null,
      status: "open",
      unmetQty: null,
      unmetValue: null,
      resolvedByType: null,
      resolvedAt: null,
    });
    expect(view.who).toBe("—");
    expect(view.claim).toBe("−20 ml → ไม่ระบุจำนวน");
    expect(view.result).toBe("รอเปิดของใหม่ หรือนับครั้งถัดไป");
    expect(view.dialogBody).toBe("— บอกว่ายังมี — · ยังรอเปิดของใหม่หรือนับครั้งถัดไป");
  });

  it("a met, checked claim resolved by an open", () => {
    const view = overrideView({
      ...base,
      status: "met",
      unmetQty: null,
      unmetValue: null,
      resolvedByType: "container_open",
      checkedBy: { staffId: base.staff.staffId, displayName: "Beam" },
      checkedAt: "2026-11-10T03:00:00.000Z",
    });
    expect(view.result).toBe("เปิดของใหม่ 9 พ.ย.");
    expect(view.checked).toBe("ตรวจแล้ว · Beam 10 พ.ย.");
    expect(view.dialogBody).toContain(" · ตรงแล้ว");
  });
});
