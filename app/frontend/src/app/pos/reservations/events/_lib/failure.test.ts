import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { failureOf } from "./failure";

describe("editor failure copy", () => {
  it("a whole-bar clash uses the board's words", () => {
    expect(failureOf(new ApiError(409, "RESERVATION_CONFLICT", "server text", null))).toEqual({
      title: "ขายตั๋ววันนี้ไม่ได้ — มีงานเหมาร้าน",
      body: "คืนนั้นยืนยันเหมาร้านแล้ว · เลือกวันอื่น",
    });
  });

  it("any other API error shows the server's message", () => {
    expect(failureOf(new ApiError(400, "VALIDATION_ERROR", "ไม่พบหมวดอีเวนต์", null)).title).toBe("ไม่พบหมวดอีเวนต์");
  });

  it("no response → try again", () => {
    expect(failureOf(new ApiError(0, "NETWORK_ERROR", "x", null)).title).toBe("บันทึกไม่สำเร็จ — ลองอีกครั้ง");
    expect(failureOf(new TypeError("offline")).title).toBe("บันทึกไม่สำเร็จ — ลองอีกครั้ง");
  });
});
