import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { capacityRefusal, earlyBirdDayOf, earlyBirdOver, earlyBirdUntilOf, saleHint } from "./sale";

describe("early bird date (P-3)", () => {
  it("sends the midnight after the picked day, in Bangkok", () => {
    expect(earlyBirdUntilOf("2026-12-14")).toBe("2026-12-15T00:00:00+07:00");
    expect(earlyBirdUntilOf("2026-12-31")).toBe("2027-01-01T00:00:00+07:00");
    expect(earlyBirdUntilOf(null)).toBeNull();
  });

  it("reads the picked day back, whatever offset the API answers in", () => {
    expect(earlyBirdDayOf("2026-12-15T00:00:00+07:00")).toBe("2026-12-14");
    expect(earlyBirdDayOf("2026-12-05T17:00:00.000Z")).toBe("2026-12-05");
    expect(earlyBirdDayOf(null)).toBeNull();
  });

  it("is over once its end has passed", () => {
    const until = "2026-12-06T00:00:00+07:00";
    expect(earlyBirdOver(until, Date.parse(until))).toBe(true);
    expect(earlyBirdOver(until, Date.parse(until) - 1)).toBe(false);
    expect(earlyBirdOver(null, Date.parse(until))).toBe(false);
  });
});

describe("sale hint (P-1)", () => {
  it("says not started for a new event or one with nothing sold or held", () => {
    const notStarted = "ยังไม่เริ่มขาย · บันทึกพร้อมอีเวนต์ · หลังเริ่มขาย ราคาที่แก้ใช้กับการซื้อใหม่เท่านั้น";
    expect(saleHint(null)).toBe(notStarted);
    expect(saleHint({ ticketsSold: 0, ticketsHeld: 0 })).toBe(notStarted);
  });

  it("counts sold and held once sales have started", () => {
    expect(saleHint({ ticketsSold: 68, ticketsHeld: 4 })).toBe("เริ่มขายแล้ว: ขายแล้ว 68 · ถือที่อยู่ 4 · ราคาที่แก้ใช้กับการซื้อใหม่เท่านั้น");
    expect(saleHint({ ticketsSold: 0, ticketsHeld: 2 })).toBe("เริ่มขายแล้ว: ขายแล้ว 0 · ถือที่อยู่ 2 · ราคาที่แก้ใช้กับการซื้อใหม่เท่านั้น");
  });
});

describe("capacity refusal (P-4)", () => {
  const message = "ต้องไม่น้อยกว่า 72 (ขายแล้ว 68 + ถือที่อยู่ 4)";

  it("takes the message of a seats-below-sold 400", () => {
    const error = new ApiError(400, "VALIDATION_ERROR", message, { field: "capacity", minimum: 72, sold: 68, held: 4 });
    expect(capacityRefusal(error)).toBe(message);
  });

  it("leaves every other refusal to the Alert", () => {
    expect(capacityRefusal(new ApiError(400, "VALIDATION_ERROR", "ราคา early bird ต้องน้อยกว่าราคาปกติ", null))).toBeNull();
    expect(capacityRefusal(new ApiError(409, "RESERVATION_CONFLICT", message, { field: "capacity", minimum: 72, sold: 68, held: 4 }))).toBeNull();
    expect(capacityRefusal(new Error(message))).toBeNull();
  });
});
