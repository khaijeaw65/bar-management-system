import type { StockListItem, StockLossDetail, StockLossOpen } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { lossDetailView } from "./loss-detail";

const TON = { staffId: "b0000000-0000-4000-8000-000000000001", displayName: "ต้น" };
const BEAM = { staffId: "b0000000-0000-4000-8000-000000000002", displayName: "Beam" };

const open = (id: string, openedAt: string, patch: Partial<StockLossOpen>): StockLossOpen => ({
  id,
  openedAt,
  openedBy: TON,
  size: "700.000",
  used: "630.000",
  missing: "70.000",
  pct: "10.00",
  overThreshold: false,
  soldBeyond: false,
  explanations: [],
  ...patch,
});

const jameson: StockLossDetail = {
  item: { id: "a0000000-0000-4000-8000-000000000001", name: "Jameson", unit: "ml", containerName: "ขวด", containerSize: "700.000" },
  opens: [
    open("d3", "2026-11-15T12:02:00.000Z", {
      used: "510.000",
      missing: "190.000",
      overThreshold: true,
      explanations: [{ id: "e1", qty: "60.000", reason: "other", note: "ขวดหล่น", createdBy: BEAM, createdAt: "2026-11-15T07:30:00.000Z" }],
    }),
    open("d2", "2026-11-14T16:10:00.000Z", { openedBy: BEAM, used: "616.000", missing: "84.000" }),
  ],
  overrides: [{ id: "f1", menuItemId: "a0000000-0000-4000-8000-000000000009", claimedQty: null, status: "open", unmetQty: null, createdAt: "2026-11-15T00:00:00.000Z" }],
};

const stock: StockListItem = {
  id: jameson.item.id,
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
  averageCost: "1.1143",
  isActive: true,
  status: "ok",
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  sinceOpen: { used: "120.000", size: "700.000" },
};

const view = (showOpenNow: boolean) =>
  lossDetailView({
    detail: jameson,
    row: undefined,
    stock,
    range: { from: "2026-11-09", to: "2026-11-15" },
    showOpenNow,
    threshold: "10",
  });

describe("loss detail (P-5)", () => {
  it("rows oldest first; each names the open before it; the oldest says เปิดครั้งก่อน", () => {
    const rows = view(true).rows;
    expect(rows.map((row) => row.name)).toEqual(["ขวดที่ 1", "ขวดที่ 2", "ขวดที่เปิดอยู่"]);
    expect(rows[0]).toMatchObject({ opened: "เปิดครั้งก่อน", until: "→ 14 พ.ย. 23:10", unexplained: "84 ml · 12%" });
    expect(rows[1]).toMatchObject({ opened: "เปิด 14 พ.ย. 23:10 · Beam", until: "→ 15 พ.ย. 19:02", unexplained: "130 ml · 19%", danger: true });
    expect(rows[1]?.badges.map((badge) => badge.label)).toEqual(["เกินเกณฑ์", "อื่น ๆ 60 ml"]);
    expect(rows[1]?.explain).toEqual({ openId: "d3", label: "ขวดที่ 2", unexplained: "130", window: "14 พ.ย. 23:10 → 15 พ.ย. 19:02" });
    expect(rows[2]).toMatchObject({ opened: "เปิด 15 พ.ย. 19:02 · ต้น", until: "ยังเปิดอยู่", used: "120 ml" });
    expect(view(false).rows).toHaveLength(2);
  });

  it("header, explanation card and override lines", () => {
    const detail = view(true);
    expect(detail.periodLine).toBe("9–15 พ.ย. · ขวด 700 ml · เกณฑ์ 10%");
    expect(detail.sumOpened).toBe("เปิด 2 ขวด · ใช้ไป 1,126 ml");
    expect(detail.sumMissing).toBe("หายไม่ทราบเหตุ 214 ml (15%) · ฿0.00");
    expect(detail.alert).toBeNull();
    expect(detail.explained).toEqual(["ขวดที่ 2 · อื่น ๆ 60 ml · ≈฿66.86 · Beam 15 พ.ย. 14:30 · ขวดหล่น"]);
    expect(detail.overrides).toEqual(["ยังมีของ · รอตรวจ · ไม่ระบุจำนวน"]);
  });

  it("a sold-beyond open: the warning, no loss on that row, nothing to explain", () => {
    const beyond = lossDetailView({
      detail: { ...jameson, opens: [open("g1", "2026-11-14T15:30:00.000Z", { used: "1050.000", missing: "0.000", soldBeyond: true })], overrides: [] },
      row: undefined,
      stock: undefined,
      range: { from: "2026-11-09", to: "2026-11-15" },
      showOpenNow: true,
      threshold: "10",
    });
    expect(beyond.alert?.body).toBe(
      "ใช้ไป 1,050 ml หลังเปิดครั้งเดียว (ขวดละ 700 ml) — คำนวณของหายของช่วงนี้ไม่ได้ · บอกบาร์ให้กดทุกครั้งที่เปิดขวด",
    );
    expect(beyond.rows).toHaveLength(1);
    expect(beyond.rows[0]).toMatchObject({ unexplained: "—", explain: null });
  });
});
