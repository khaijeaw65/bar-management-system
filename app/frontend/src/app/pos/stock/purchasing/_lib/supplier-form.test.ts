import { describe, expect, it } from "vitest";
import { checkSupplier, draftOf } from "./supplier-form";

describe("supplier form (P-3)", () => {
  it("a new supplier starts with the given credit days; empty optional inputs become null", () => {
    const draft = { ...draftOf(null, 30), name: "  ร้านน้ำแข็ง  ", contactName: "เจ๊ใจ" };
    expect(checkSupplier(draft)).toEqual({
      body: { name: "ร้านน้ำแข็ง", contactName: "เจ๊ใจ", phone: null, lineId: null, creditDays: 30, note: null },
      errors: {},
    });
    expect(draftOf(null, 0).creditDays).toBe("0");
  });

  it("an empty name and bad credit days give the contract messages", () => {
    const { body, errors } = checkSupplier({ ...draftOf(null, 30), creditDays: "400" });
    expect(body).toBeNull();
    expect(errors).toEqual({ name: "กรุณากรอกชื่อผู้ขาย", creditDays: "เครดิตวันต้องไม่เกิน 365 วัน" });
    expect(checkSupplier({ ...draftOf(null, 30), name: "x", creditDays: "1.5" }).errors.creditDays).toBe("เครดิตวันต้องเป็นจำนวนเต็ม");
  });
});
