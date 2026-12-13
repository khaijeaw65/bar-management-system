import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { buyRefusal, seatCap, SEND_FAILED, slipRefusal } from "./ticket-refusal";

const refused = (code: string, data: unknown = null, retryAfterSeconds: number | null = null) =>
  new ApiError(409, code, `message of ${code}`, data, { retryAfterSeconds });

const context = { askedQty: 4, maxPerPhone: 10 };

describe("seatCap", () => {
  it.each([
    [refused("SOLD_OUT", { available: 3 }), { reason: "sold_out", seats: 3 }],
    [refused("HOLD_LIMIT", { reason: "per_order", remaining: 6 }), { reason: "per_order", seats: 6 }],
    [refused("HOLD_LIMIT", { reason: "per_phone", remaining: 0 }), { reason: "per_phone", seats: 0 }],
    [refused("HOLD_LIMIT", { reason: "rate", remaining: 0 }), null],
    [refused("SOLD_OUT", null), null],
    [refused("BOT_CHECK_FAILED"), null],
  ])("%o", (error, cap) => {
    expect(seatCap(error)).toEqual(cap);
  });
});

describe("buyRefusal", () => {
  it.each([
    [refused("BOT_CHECK_FAILED"), "danger", "ยืนยันว่าไม่ใช่บอทไม่สำเร็จ", "ติ๊กยืนยันอีกครั้งแล้วกดซื้อ"],
    [refused("HOLD_LIMIT", { reason: "per_phone", remaining: 2 }), "warning", "เกินจำนวนที่ซื้อได้", "เบอร์นี้ซื้อได้อีก 2 ใบ"],
    [refused("HOLD_LIMIT", { reason: "per_phone", remaining: 0 }), "warning", "เกินจำนวนที่ซื้อได้", "เบอร์นี้ซื้อครบแล้ว"],
    [refused("HOLD_LIMIT", { reason: "rate", remaining: 0 }, 90), "warning", "ลองบ่อยเกินไป", "ลองใหม่ได้อีกครั้งใน 2 นาที"],
    [refused("RATE_LIMITED"), "warning", "ลองบ่อยเกินไป", "ลองใหม่ภายหลัง"],
    [refused("VALIDATION_ERROR"), "danger", "message of VALIDATION_ERROR", null],
    [refused("PROMPTPAY_NOT_SET"), "danger", SEND_FAILED, null],
    [new Error("boom"), "danger", SEND_FAILED, null],
  ])("%o", (error, status, title, body) => {
    expect(buyRefusal(error, context)).toEqual({ status, title, body });
  });

  it("names the asked and the free seats when seats run short, and both caps per order", () => {
    expect(buyRefusal(refused("SOLD_OUT", { available: 3 }), context)).toEqual({
      status: "warning",
      title: "ตั๋วเหลือ 3 ใบ",
      body: "ขอ 4 ใบไม่ได้ — ลดเหลือ 3 ใบแล้วกดซื้อ · นับหลังหักคนที่กำลังชำระเงินอยู่",
    });
    expect(buyRefusal(refused("HOLD_LIMIT", { reason: "per_order", remaining: 6 }), context)).toEqual({
      status: "accent",
      title: "สูงสุด 6 ใบต่อครั้ง",
      body: "ปุ่ม + ปิดแล้ว · ต้องการมากกว่านี้ ซื้ออีกครั้งด้วยเบอร์เดิมได้รวมไม่เกิน 10 ใบต่องาน",
    });
  });
});

describe("slipRefusal", () => {
  it("ends the hold only when the seats are gone", () => {
    expect(slipRefusal(refused("HOLD_EXPIRED_SOLD_OUT"), "600.00")).toMatchObject({
      title: "ที่เต็มแล้ว — ออกตั๋วไม่ได้",
      body: "เราได้รับสลิป ฿600.00 แล้ว กรุณาติดต่อร้านเพื่อคืนเงิน",
      contact: true,
      ended: true,
    });
  });

  it.each([
    ["SLIP_ALREADY_USED", "สลิปนี้ถูกใช้ไปแล้ว", "ส่งสลิปของการโอนครั้งนี้", false],
    ["SLIP_AMOUNT_MISMATCH", "ยอดในสลิปไม่ตรง — ติดต่อร้าน", "ต้องโอน ฿600.00", true],
    ["SLIP_INVALID", "message of SLIP_INVALID", null, false],
    ["SLIP_PENDING", "message of SLIP_PENDING", null, false],
    ["SLIP_SERVICE_UNAVAILABLE", "message of SLIP_SERVICE_UNAVAILABLE", null, false],
    ["SLIP_WRONG_RECEIVER", "message of SLIP_WRONG_RECEIVER", null, true],
    ["SLIP_RECEIVER_UNCLEAR", "message of SLIP_RECEIVER_UNCLEAR", null, true],
    ["INVALID_STATE_TRANSITION", SEND_FAILED, null, false],
  ])("%s", (code, title, body, contact) => {
    expect(slipRefusal(refused(code), "600.00")).toEqual({ status: "danger", title, body, contact, ended: false });
  });
});
