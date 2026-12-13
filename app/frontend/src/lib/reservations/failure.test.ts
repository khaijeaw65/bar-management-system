import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { failureOf } from "./failure";

describe("failureOf (P-10)", () => {
  it("conflict → the AC 7 copy, not the server message", () => {
    expect(failureOf(new ApiError(409, "RESERVATION_CONFLICT", "ช่วงเวลานี้มีการเหมาร้านแล้ว", null))).toEqual({
      title: "จองไม่ได้ — ช่วงเวลานี้มีงานเหมาร้าน",
      body: "เลือกวันอื่น หรือแจ้งลูกค้า",
    });
  });

  it("other 4xx → the server message; network → retry copy", () => {
    expect(failureOf(new ApiError(400, "VALIDATION_ERROR", "ไม่พบโต๊ะ หรือโต๊ะนี้ปิดใช้แล้ว", null)).title).toBe("ไม่พบโต๊ะ หรือโต๊ะนี้ปิดใช้แล้ว");
    expect(failureOf(new ApiError(0, "NETWORK_ERROR", "Network Error", null)).title).toBe("บันทึกไม่สำเร็จ — ลองอีกครั้ง");
  });
});
