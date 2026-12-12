import type { StockListItem } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { checkAdjust, checkExplain, quantityDisplay } from "./loss-forms";

const KEY = "c0000000-0000-4000-8000-000000000001";
const explainCtx = { unexplained: "150", unit: "ml" as const, container: "ขวด", averageCost: "1.5000" };

describe("ใส่เหตุผล (P-7)", () => {
  it("valid: the effect line and the body without an empty note", () => {
    const check = checkExplain({ qty: " 60 ", reason: "spill", note: " " }, explainCtx);
    expect(check.effect).toBe("หายไม่ทราบเหตุ 150 → 90 ml · ≈฿90.00 ย้ายไป ตัดออกมีเหตุผล · คงเหลือไม่เปลี่ยน");
    expect(check.body).toEqual({ qty: "60", reason: "spill" });
  });

  it("invalid: qty over the unexplained, อื่น ๆ without a note, counted", () => {
    const check = checkExplain({ qty: "200", reason: "other", note: "" }, explainCtx);
    expect(check.errors).toEqual({ qty: "ไม่เกิน 150 ml ที่หายในขวดนี้", rest: null, note: "กรุณาใส่หมายเหตุ" });
    expect(check.effect).toBe("ยังบันทึกไม่ได้ — แก้ 2 จุด");
    expect(check.body).toBeNull();
    expect(checkExplain({ qty: "0", reason: "spill", note: "" }, explainCtx).errors.qty).toBe("ต้องมากกว่า 0");
    expect(checkExplain({ qty: "abc", reason: "spill", note: "" }, explainCtx).errors.qty).toBe("ต้องมากกว่า 0");
  });
});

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
const adjustCtx = { unit: "ml" as const, container: { name: "ขวด", size: "700.000" }, stock: jameson };

describe("ปรับยอด (P-8)", () => {
  it("one bottle out: before → after, the cost, the body in base units", () => {
    const check = checkAdjust({ direction: "out", containers: "1", rest: "", reason: "spill", note: "ขวดใหม่ตก" }, adjustCtx, KEY);
    expect(check.effect).toBe("คงเหลือ 1 ขวด + 420 ml → 0 ขวด + 420 ml · −≈฿1,050.00 · บันทึกเป็น ปรับยอด");
    expect(check.body).toEqual({ direction: "out", qty: "700", reason: "spill", note: "ขวดใหม่ตก", clientKey: KEY });
    expect(quantityDisplay("700", adjustCtx)).toBe("1 ขวด");
  });

  it("in, with a remainder", () => {
    const check = checkAdjust({ direction: "in", containers: "0", rest: "350", reason: "other", note: "นับเจอ" }, adjustCtx, KEY);
    expect(check.effect).toBe("คงเหลือ 1 ขวด + 420 ml → 2 ขวด + 70 ml · +≈฿525.00 · บันทึกเป็น ปรับยอด");
  });

  it("client errors: remainder ≥ size, nothing to move", () => {
    expect(checkAdjust({ direction: "out", containers: "0", rest: "800", reason: "spill", note: "" }, adjustCtx, KEY).errors.rest).toBe(
      "เศษต้องน้อยกว่า 700 ml",
    );
    const empty = checkAdjust({ direction: "out", containers: "0", rest: "0", reason: "spill", note: "" }, adjustCtx, KEY);
    expect(empty.errors.qty).toBe("ต้องมากกว่า 0");
    expect(empty.body).toBeNull();
  });

  it("no container: one base-unit field; unknown stock drops the before → after", () => {
    const check = checkAdjust({ direction: "out", containers: "", rest: "2", reason: "spill", note: "" }, { unit: "piece", container: null, stock: undefined }, KEY);
    expect(check.effect).toBe("−≈฿0.00 · บันทึกเป็น ปรับยอด");
    expect(check.body?.qty).toBe("2");
  });
});
