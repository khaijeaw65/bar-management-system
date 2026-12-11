import type { ContainerOpenResult, StockListItem } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { formatAmount, metaOf, openedToast, openStateOf, undoneToast, wholePct, type WithContainer } from "./open-copy";

const JAMESON: WithContainer<StockListItem> = {
  id: "a0000000-0000-4000-8000-000000000001",
  name: "Jameson",
  category: "A",
  unit: "ml",
  containerName: "ขวด",
  containerSize: "700.000",
  quantityOnHand: "1120.000",
  lowStockThreshold: "1400.000",
  auto86Enabled: true,
  purchaseUnit: null,
  unitsPerPurchase: null,
  isActive: true,
  status: "low",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  sinceOpen: { used: "510.000", size: "700.000" },
};

function opened(previous: ContainerOpenResult["previous"]): ContainerOpenResult {
  return { id: "b0000000-0000-4000-8000-000000000001", openedAt: "2026-12-12T10:00:00.000Z", previous };
}

describe("numbers (P-7)", () => {
  it("trims quantities and groups thousands", () => {
    expect(formatAmount("1050.000")).toBe("1,050");
    expect(formatAmount("30000.000")).toBe("30,000");
    expect(formatAmount("12.500")).toBe("12.5");
  });

  it("rounds the percentage to a whole number, half up", () => {
    expect(wholePct("27.14")).toBe("27");
    expect(wholePct("12.50")).toBe("13");
    expect(wholePct("10.00")).toBe("10");
  });
});

describe("row texts (P-4, P-9, P-12)", () => {
  it("shows the sold bar, a new container and sold beyond", () => {
    expect(openStateOf(JAMESON)).toMatchObject({ text: "ขายไป 510 / 700 ml", barPct: 72, openable: true });
    expect(openStateOf({ ...JAMESON, sinceOpen: { used: "0.000", size: "700.000" } }).text).toBe("ขวดใหม่ · ขายไป 0 / 700 ml");
    expect(openStateOf({ ...JAMESON, sinceOpen: { used: "1050.000", size: "700.000" } })).toMatchObject({
      text: "ขายไป 1,050 / 700 ml · เกิน 1 ขวด",
      tone: "warning",
      barPct: 100,
    });
  });

  it("says why a row cannot be opened", () => {
    expect(openStateOf({ ...JAMESON, sinceOpen: null })).toMatchObject({ text: "ยังไม่เคยเปิด", barPct: null, openable: true });
    expect(openStateOf({ ...JAMESON, status: "out" })).toMatchObject({ text: "หมด — รอรับของ (ปิดขายอัตโนมัติอยู่)", openable: false, note: "" });
    expect(openStateOf({ ...JAMESON, status: "out", auto86Enabled: false }).text).toBe("หมด — รอรับของ");
    expect(openStateOf({ ...JAMESON, containerName: null, containerSize: null, sinceOpen: null })).toMatchObject({
      text: "—",
      openable: false,
      note: "ไม่มีภาชนะ",
    });
    expect(openStateOf({ ...JAMESON, category: "C", containerName: null, containerSize: null, status: null, sinceOpen: null })).toMatchObject({
      text: "ไม่นับสต็อก",
      openable: false,
      note: "ไม่มีภาชนะ",
    });
  });

  it("writes the name meta", () => {
    expect(metaOf(JAMESON)).toBe("A · ขวด 700 ml");
    expect(metaOf({ ...JAMESON, category: "B", containerName: null, containerSize: null })).toBe("B · ml");
    expect(metaOf({ ...JAMESON, category: "C" })).toBe("C · ไม่นับ");
  });
});

describe("toasts (P-7)", () => {
  it("first open: success, no body", () => {
    expect(openedToast(JAMESON, opened(null))).toEqual({ tone: "success", title: "เปิด Jameson ขวดใหม่แล้ว" });
  });

  it("within threshold, over threshold, sold beyond", () => {
    const base = { size: "700.000", overThreshold: false, soldBeyond: false };
    expect(openedToast(JAMESON, opened({ ...base, used: "630.000", missing: "70.000", pct: "10.00" }))).toEqual({
      tone: "success",
      title: "เปิด Jameson ขวดใหม่แล้ว",
      description: "ขวดก่อนขายไป 630 / 700 ml · หาย 70 ml (10%) อยู่ในเกณฑ์",
    });
    expect(openedToast(JAMESON, opened({ ...base, used: "510.000", missing: "190.000", pct: "27.14", overThreshold: true }))).toEqual({
      tone: "warning",
      title: "เปิด Jameson ขวดใหม่ · หาย 27%",
      description: "ขวดก่อนขายไป 510 / 700 ml · หาย 190 ml เกินเกณฑ์ — เจ้าของจะเห็นใน ของหาย",
    });
    expect(openedToast(JAMESON, opened({ ...base, used: "1050.000", missing: "0.000", pct: "0.00", soldBeyond: true }))).toEqual({
      tone: "warning",
      title: "Jameson ขายเกิน 1 ขวด",
      description: "ขายไป 1,050 ml ตั้งแต่เปิดครั้งก่อน — อาจลืมกด เปิดของใหม่ · ไม่คิดเป็นของหาย · ครั้งหน้ากดทุกครั้งที่เปิดขวด",
    });
  });

  it("undone: info, no numbers", () => {
    expect(undoneToast(JAMESON)).toEqual({ tone: "info", title: "เลิกเปิด Jameson ขวดใหม่แล้ว", description: "กลับไปนับขวดเดิม" });
  });
});
