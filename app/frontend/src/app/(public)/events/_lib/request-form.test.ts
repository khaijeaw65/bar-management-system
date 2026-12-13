import { ReservationRequestWriteSchema } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { checkRequest, checkSummary, newRequestValues, sentSummary, toRequestBody, type CheckContext } from "./request-form";

const TODAY = "2026-12-10";
const seatsContext: CheckContext = { scope: "seats", today: TODAY, lastDay: "2027-06-30", hasToken: true };
const wholeContext: CheckContext = { ...seatsContext, scope: "whole_bar" };

const tableValues = {
  ...newRequestValues("seats", TODAY),
  name: " คุณบี ",
  phone: "081-234 4421",
  headcount: "6",
  date: "2026-12-12",
  start: "20:30",
  note: "ขอนั่งใกล้เวที",
  consent: true,
};

describe("defaults", () => {
  it("table: today 20:00, 2 people · whole bar: no date, 19:00–02:00, 20 people", () => {
    expect(newRequestValues("seats", TODAY)).toMatchObject({ date: TODAY, start: "20:00", end: null, headcount: "2" });
    expect(newRequestValues("whole_bar", TODAY)).toMatchObject({ date: null, start: "19:00", end: "02:00", headcount: "20" });
  });
});

describe("checkRequest", () => {
  it("passes a valid form", () => {
    expect(checkRequest(tableValues, seatsContext)).toEqual({});
  });

  it("names every wrong field, and the summary counts them", () => {
    const errors = checkRequest({ ...newRequestValues("seats", TODAY), phone: "08x-123" }, seatsContext);
    expect(errors).toEqual({ name: "ใส่ชื่อ", phone: "เบอร์โทร 10 หลัก", consent: "ติ๊กยินยอมก่อนส่ง" });
    expect(checkSummary(errors)).toEqual({ title: "ยังส่งไม่ได้ — แก้ 3 จุด", body: "ใส่ชื่อ เบอร์โทร 10 หลัก และติ๊กยินยอม" });
  });

  it("phone: 10 digits starting with 0 after spaces and dashes", () => {
    expect(checkRequest({ ...tableValues, phone: "0812344421" }, seatsContext).phone).toBeUndefined();
    expect(checkRequest({ ...tableValues, phone: "812344421" }, seatsContext).phone).toBe("เบอร์โทร 10 หลัก");
    expect(checkRequest({ ...tableValues, phone: "+66812344421" }, seatsContext).phone).toBe("เบอร์โทร 10 หลัก");
  });

  it("headcount 1–500, date in range, times, note length, bot token", () => {
    expect(checkRequest({ ...tableValues, headcount: "0" }, seatsContext).headcount).toBe("ใส่จำนวนคน");
    expect(checkRequest({ ...tableValues, headcount: "2.5" }, seatsContext).headcount).toBe("ใส่จำนวนคน");
    expect(checkRequest({ ...tableValues, date: "2026-12-09" }, seatsContext).date).toBe("เลือกวัน");
    expect(checkRequest({ ...tableValues, date: "2027-07-01" }, seatsContext).date).toBe("เกินช่วงที่เปิดรับจอง");
    expect(checkRequest({ ...tableValues, start: null }, seatsContext).start).toBe("ใส่เวลา");
    expect(checkRequest({ ...tableValues, note: "ก".repeat(1001) }, seatsContext).note).toBe("ยาวเกิน 1000 ตัวอักษร");
    expect(checkRequest(tableValues, { ...seatsContext, hasToken: false })).toEqual({ token: "ติ๊กยืนยันว่าไม่ใช่บอท" });
    expect(checkRequest({ ...tableValues, name: "ก".repeat(101) }, seatsContext).name).toBe("ชื่อยาวเกิน 100 ตัวอักษร");
  });

  it("whole bar: a picked date and an end", () => {
    const whole = { ...tableValues, ...newRequestValues("whole_bar", TODAY), name: "คุณเอช", phone: "0812344421", consent: true };
    expect(checkRequest(whole, wholeContext)).toEqual({ date: "เลือกวัน" });
    expect(checkRequest({ ...whole, date: "2026-12-26", end: null }, wholeContext)).toEqual({ end: "ใส่เวลาเลิก" });
  });
});

describe("body and sent summary", () => {
  it("table body: Bangkok offset, phone digits, trimmed name, note always present", () => {
    const body = toRequestBody(tableValues, "seats", "token-1");
    expect(body).toEqual({
      scope: "seats",
      startsAt: "2026-12-12T20:30:00+07:00",
      guestName: "คุณบี",
      guestPhone: "0812344421",
      headcount: 6,
      note: "ขอนั่งใกล้เวที",
      consent: true,
      turnstileToken: "token-1",
    });
    expect(ReservationRequestWriteSchema.safeParse(body).success).toBe(true);
    expect(toRequestBody({ ...tableValues, note: "  " }, "seats", "t").note).toBeNull();
    expect(sentSummary(body)).toBe("ส. 12 ธ.ค. · 20:30 · 6 คน · คุณบี");
  });

  it("whole-bar body: an end at or before the start is the next day", () => {
    const values = { ...tableValues, date: "2026-12-26", start: "19:00", end: "02:00", headcount: "25" };
    const body = toRequestBody(values, "whole_bar", "t");
    expect([body.startsAt, body.endsAt]).toEqual(["2026-12-26T19:00:00+07:00", "2026-12-27T02:00:00+07:00"]);
    expect(ReservationRequestWriteSchema.safeParse(body).success).toBe(true);
    expect(sentSummary(body)).toBe("ส. 26 ธ.ค. · 19:00–02:00 · 25 คน · คุณบี");
    expect(toRequestBody({ ...values, end: "23:00" }, "whole_bar", "t").endsAt).toBe("2026-12-26T23:00:00+07:00");
    expect(toRequestBody({ ...values, end: "19:00" }, "whole_bar", "t").endsAt).toBe("2026-12-27T19:00:00+07:00");
  });
});
