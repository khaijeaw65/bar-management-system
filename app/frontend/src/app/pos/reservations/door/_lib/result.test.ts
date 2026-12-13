import type { TicketCheckInResult } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { refusalResult, thaiDate, validResult } from "./result";

// BRIEF-147 P-5.
const ok: TicketCheckInResult = {
  shortCode: "K7Q2MD",
  buyerName: "คุณบี",
  position: 1,
  holdQty: 2,
  checkedInAt: "2026-12-12T13:14:00.000Z",
  otherUnused: ["K7Q2ME"],
};

const refused = (code: string, data: unknown) => refusalResult(new ApiError(409, code, "x", data), "K7Q2MD");

describe("validResult", () => {
  it("names the buyer, the time, the event and how many are still out", () => {
    expect(validResult(ok, "Vinyl Night vol.3")).toEqual({
      tone: "success",
      badge: "ใช้ได้",
      code: "K7Q2MD",
      title: "คุณบี · ใบที่ 1 / 2",
      body: "เช็กอินแล้ว 20:14 · Vinyl Night vol.3 · อีก 1 ใบยังไม่เข้า",
      nextCode: "K7Q2ME",
      offersSearch: false,
    });
  });

  it("drops the last part and the next button when nobody is left", () => {
    expect(validResult({ ...ok, otherUnused: [] }, "Vinyl Night vol.3")).toMatchObject({
      body: "เช็กอินแล้ว 20:14 · Vinyl Night vol.3",
      nextCode: null,
    });
  });
});

describe("refusalResult", () => {
  it("says who let a used ticket in, and only the time when the name is unknown", () => {
    const data = { checkedInAt: "2026-12-12T13:14:00.000Z", checkedInByName: "แนน" };
    expect(refused("TICKET_USED", data).body).toBe("เช็กอิน 20:14 โดย แนน — ถ้าลูกค้ายืนยันว่ายังไม่เข้า ให้เรียกผู้จัดการ");
    expect(refused("TICKET_USED", { ...data, checkedInByName: null }).body).toBe(
      "เช็กอิน 20:14 — ถ้าลูกค้ายืนยันว่ายังไม่เข้า ให้เรียกผู้จัดการ",
    );
  });

  it("names the other event with its Thai date", () => {
    expect(thaiDate("2026-11-14T13:00:00.000Z")).toBe("ส. 14 พ.ย. 2569");
    // 00:30 on 1 January in Bangkok is still 31 December in UTC.
    expect(thaiDate("2026-12-31T17:30:00.000Z")).toBe("ศ. 1 ม.ค. 2570");
    const data = { eventTitle: "Vinyl Night vol.2", startsAt: "2026-11-14T13:00:00.000Z" };
    expect(refused("TICKET_WRONG_EVENT", data)).toMatchObject({
      tone: "warning",
      badge: "ผิดงาน",
      body: "Vinyl Night vol.2 · ส. 14 พ.ย. 2569 — ใช้คืนนี้ไม่ได้",
    });
  });

  it("offers the search only for an unknown code", () => {
    expect(refused("TICKET_NOT_FOUND", null)).toMatchObject({ tone: "neutral", badge: "ไม่พบ", offersSearch: true });
  });

  it("says nothing about the ticket when the check itself failed", () => {
    for (const result of [
      refused("INTERNAL_ERROR", null),
      refused("TICKET_USED", null),
      refusalResult(new Error("offline"), "K7Q2MD"),
    ]) {
      expect(result).toMatchObject({ title: "ตรวจไม่สำเร็จ — ลองอีกครั้ง", badge: null, code: null, offersSearch: false });
    }
  });
});
