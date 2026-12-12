import type { StockListItem, StockLossRow } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { lossRowView, lossTiles } from "./loss-copy";

const stock = (patch: Partial<StockListItem>): StockListItem => ({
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
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  sinceOpen: null,
  ...patch,
});

const row = (patch: Partial<StockLossRow>): StockLossRow => ({
  inventoryItemId: "a0000000-0000-4000-8000-000000000001",
  name: "Jameson",
  unit: "ml",
  opens: 3,
  used: "1830.000",
  missing: "270.000",
  explained: "40.000",
  unmetQty: "30.000",
  unaccounted: "260.000",
  unaccountedValue: "390.00",
  flagged: true,
  overThreshold: true,
  soldBeyond: false,
  ...patch,
});

describe("loss row (P-3)", () => {
  it("over threshold with unmet: pct of opens × size, unmet in the value sub-line", () => {
    expect(lossRowView(row({}), stock({}))).toMatchObject({
      meta: "A · ขวด 700 ml",
      opened: "3 ขวด",
      used: "1,830 / 2,100 ml",
      unexplained: "230 ml · 11%",
      danger: true,
      value: "฿390.00",
      valueSub: "รวม ยังมีของ ไม่ตรง ฿45.00",
      badges: [
        { tone: "danger", label: "เกินเกณฑ์" },
        { tone: "warning", label: "ยังมีของ ไม่ตรง" },
      ],
    });
  });

  it("sold beyond only: dashes and the ขายเกิน sub-line", () => {
    const view = lossRowView(
      row({ opens: 1, used: "1050.000", missing: "0.000", explained: "0.000", unmetQty: "0.000", unaccountedValue: "0.00", overThreshold: false, soldBeyond: true }),
      stock({}),
    );
    expect(view).toMatchObject({ used: "1,050 / 700 ml", unexplained: "—", value: "—", valueSub: "ขายเกิน 1 ขวด" });
  });

  it("no container: no ควรได้, no pct; cost per unit as the sub-line", () => {
    const view = lossRowView(
      row({ unit: "piece", opens: 2, used: "38.000", missing: "2.000", explained: "0.000", unmetQty: "0.000", unaccountedValue: "30.00", overThreshold: false }),
      stock({ unit: "piece", containerName: null, containerSize: null, averageCost: "15.0000" }),
    );
    expect(view).toMatchObject({ meta: "A · ชิ้น", opened: "2", used: "—", unexplained: "2 ชิ้น", valueSub: "฿15.00 / ชิ้น", badges: [] });
  });

  it("count-settled unmet only (opens 0) and an archived item (no stock row)", () => {
    const view = lossRowView(row({ opens: 0, used: "0.000", missing: "0.000", explained: "0.000", overThreshold: false }), undefined);
    expect(view).toMatchObject({ meta: null, opened: "—", used: "—", unexplained: "—", valueSub: "รวม ยังมีของ ไม่ตรง ฿0.00" });
  });
});

describe("tiles (P-4)", () => {
  it("sums value and explained cost, counts flags", () => {
    const rows = [
      row({}),
      row({ inventoryItemId: "a0000000-0000-4000-8000-000000000002", name: "Gin", unmetQty: "0.000", explained: "0.000", unaccountedValue: "0.00", overThreshold: false, soldBeyond: true }),
    ];
    const tiles = lossTiles(rows, new Map([[stock({}).id, stock({})]]), "10", "6–12 ธ.ค.");
    expect(tiles).toEqual([
      { label: "หายรวม (ที่มูลค่าทุน)", value: "฿390.00", sub: "6–12 ธ.ค." },
      { label: "เกินเกณฑ์ 10%", value: "1 รายการ", sub: "Jameson" },
      { label: "ต้องตรวจ", value: "2", sub: "อาจลืมกด 1 · ยังมีของ ไม่ตรง 1" },
      { label: "ตัดออกมีเหตุผล", value: "≈ ฿60.00", sub: "ไม่นับเป็นของหาย" },
    ]);
  });
});
