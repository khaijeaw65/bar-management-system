import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { refusalCopy, type RefusalContext } from "./refusal";

const LINE = "https://line.me/R/ti/p/@theloftbar";
const context: RefusalContext = { date: "2026-12-12", horizonMonth: "2027-06", lineOaUrl: LINE, phone: "0812340000", botFailures: 1 };
const error = (status: number, code: string, message = "", retryAfterSeconds: number | null = null) =>
  new ApiError(status, code, message, null, { retryAfterSeconds });

describe("refusalCopy", () => {
  it("bot check: LINE only from the second failure in a row, else the phone", () => {
    const bot = error(403, "BOT_CHECK_FAILED");
    expect(refusalCopy(bot, context)).toEqual({
      status: "danger",
      title: "ยืนยันว่าไม่ใช่บอทไม่สำเร็จ",
      body: "ติ๊กยืนยันอีกครั้งแล้วกดส่ง",
      contact: null,
      dateError: null,
    });
    expect(refusalCopy(bot, { ...context, botFailures: 2 }).contact).toEqual({ text: " หรือทักทาง LINE", href: LINE });
    expect(refusalCopy(bot, { ...context, botFailures: 2, lineOaUrl: null }).contact).toEqual({
      text: " หรือโทรหาร้าน",
      href: "tel:0812340000",
    });
  });

  it("conflict names the picked night and marks the date", () => {
    expect(refusalCopy(error(409, "RESERVATION_CONFLICT"), context)).toMatchObject({
      status: "warning",
      title: "วันที่เลือกร้านปิดรับลูกค้าทั่วไป",
      body: "ส. 12 ธ.ค. มีงานเหมาร้าน — เลือกวันอื่น",
      dateError: "วันที่เลือกปิดรับลูกค้าทั่วไป",
    });
  });

  it("rate limit: minutes under an hour, hours above, unknown wait, LINE when set", () => {
    expect(refusalCopy(error(429, "RATE_LIMITED", "", 60), context)).toMatchObject({
      status: "warning",
      title: "ส่งคำขอบ่อยเกินไป",
      body: "ลองใหม่ได้อีกครั้งใน 1 นาที",
      contact: { text: " หรือทักทาง LINE", href: LINE },
    });
    expect(refusalCopy(error(429, "RATE_LIMITED", "", 61), context).body).toBe("ลองใหม่ได้อีกครั้งใน 2 นาที");
    expect(refusalCopy(error(429, "RATE_LIMITED", "", 86_400), context).body).toBe("ลองใหม่ได้อีกครั้งใน 24 ชม.");
    expect(refusalCopy(error(429, "RATE_LIMITED"), { ...context, lineOaUrl: null })).toMatchObject({
      body: "ลองใหม่ภายหลัง",
      contact: null,
    });
  });

  it("beyond the horizon names the last month", () => {
    expect(refusalCopy(error(409, "RESERVATION_NOT_OPEN"), context)).toMatchObject({
      status: "warning",
      title: "ยังไม่เปิดรับจองวันนั้น",
      body: "รับจองล่วงหน้าได้ถึงสิ้นเดือน มิ.ย. 2570 — เลือกวันอื่น",
      dateError: "เกินช่วงที่เปิดรับจอง",
    });
  });

  it("only VALIDATION_ERROR shows the server message; everything else is the catch-all", () => {
    expect(refusalCopy(error(400, "VALIDATION_ERROR", "เวลาจองต้องเป็นเวลาในอนาคต"), context)).toMatchObject({
      status: "danger",
      title: "เวลาจองต้องเป็นเวลาในอนาคต",
    });
    for (const failure of [error(500, "INTERNAL_ERROR", "Internal server error"), error(0, "NETWORK_ERROR", "x"), new Error("x")]) {
      expect(refusalCopy(failure, context)).toMatchObject({ status: "danger", title: "ส่งไม่สำเร็จ — ลองอีกครั้ง", body: null });
    }
  });
});
