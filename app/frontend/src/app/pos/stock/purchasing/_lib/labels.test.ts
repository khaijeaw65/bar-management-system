import type { Receipt } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { bangkokDateOf, bangkokToday, daysBetween, paidAtOf } from "./dates";
import { baseWord, paymentView, receiptLabel, unitLabel } from "./labels";

const receipt = (over: Partial<Receipt>): Receipt => ({
  id: "b0000000-0000-4000-8000-000000000021",
  source: "po",
  po: { id: "b0000000-0000-4000-8000-000000000012", poNo: "PO-0010", status: "closed_short" },
  supplierId: null,
  supplierName: null,
  receivedAt: "2026-12-10T03:00:00.000Z",
  total: "100.00",
  paymentMethod: "transfer",
  paid: false,
  dueDate: "2026-12-20",
  paidAt: null,
  cancelledAt: null,
  photoUrl: null,
  lines: [],
  createdAt: "2026-12-10T03:00:00.000Z",
  ...over,
});

describe("purchasing dates (P-8)", () => {
  it("today and an instant's date are the Bangkok calendar date", () => {
    expect(bangkokToday(new Date("2026-12-11T17:30:00Z"))).toBe("2026-12-12");
    expect(bangkokToday(new Date("2026-12-11T16:59:00Z"))).toBe("2026-12-11");
    expect(bangkokDateOf("2026-12-11T17:00:00.000Z")).toBe("2026-12-12");
    expect(daysBetween("2026-12-05", "2026-12-12")).toBe(7);
  });

  it("today pays with no paidAt; an earlier day at noon Bangkok", () => {
    expect(paidAtOf("2026-12-12", "2026-12-12")).toEqual({});
    expect(paidAtOf("2026-12-11", "2026-12-12")).toEqual({ paidAt: "2026-12-11T12:00:00+07:00" });
  });
});

describe("purchasing labels (P-5, P-11)", () => {
  it("unit label and base word", () => {
    expect(unitLabel({ purchaseUnit: "ลัง", containerName: "ขวด", unit: "ml" })).toBe("ลัง");
    expect(unitLabel({ purchaseUnit: null, containerName: "ขวด", unit: "ml" })).toBe("ขวด");
    expect(unitLabel({ purchaseUnit: null, containerName: null, unit: "piece" })).toBe("ชิ้น");
    expect(baseWord({ containerName: null, unit: "ml" })).toBe("ml");
  });

  it("payment badge per receipt state", () => {
    expect(paymentView(receipt({}), "2026-12-12")).toEqual({ label: "ค้างจ่าย", tone: "warning", sub: "ครบกำหนด 20 ธ.ค." });
    expect(paymentView(receipt({ dueDate: "2026-12-05" }), "2026-12-12")).toMatchObject({ label: "เลยกำหนด 7 วัน", tone: "danger" });
    expect(paymentView(receipt({ paid: true, paidAt: "2026-12-11T05:00:00.000Z" }), "2026-12-12")).toEqual({
      label: "จ่ายแล้ว",
      tone: "success",
      sub: "โอน / PromptPay · 11 ธ.ค.",
    });
    expect(paymentView(receipt({ cancelledAt: "2026-12-12T05:00:00.000Z" }), "2026-12-12")).toEqual({
      label: "ยกเลิก",
      tone: "muted",
      sub: "ยกเลิก 12 ธ.ค.",
    });
  });

  it("names a receipt by PO number or as a cash buy with its date", () => {
    expect(receiptLabel(receipt({}))).toBe("PO-0010");
    expect(receiptLabel(receipt({ po: null }))).toBe("ซื้อหน้าร้าน 10 ธ.ค.");
  });
});
