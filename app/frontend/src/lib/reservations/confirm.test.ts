import type { Reservation } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { reservationSeed } from "@/mocks/reservations";
import { rowDepositText } from "./rows";
import {
  busyValues,
  clearedText,
  confirmValues,
  depositDefault,
  depositHint,
  moneyOf,
  nightOverlaps,
  nightRange,
  overlapItems,
  requestInfo,
  requestRefusal,
  toConfirmBody,
  toWholeBarBody,
  wholeBarBlocked,
  wholeBarButton,
  wholeBarInfo,
  wholeBarRefusal,
  wholeBarTitle,
} from "./confirm";

const rows = reservationSeed(false, true);
const byGuest = (guest: string): Reservation => {
  const found = rows.find((row) => row.guestName === guest);
  if (!found) throw new Error(guest);
  return found;
};
const D = byGuest("คุณดี");
const H = byGuest("คุณเอช");
const NOW = Date.parse("2026-12-10T12:56:00Z");
const T6 = "a0000000-0000-4000-8000-000000000006";

describe("money (P-4)", () => {
  it.each([
    ["5000", "5000.00"],
    ["5,000", "5000.00"],
    ["0", "0.00"],
    ["12.5", "12.50"],
    ["12.", "12.00"],
  ])("%s → %s", (text, amount) => expect(moneyOf(text)).toEqual({ amount }));

  it("empty and malformed amounts", () => {
    expect(moneyOf("  ")).toEqual({ error: "ใส่จำนวนเงิน (0 ได้)" });
    for (const text of ["abc", "1.234", "-5", "1e3"]) expect(moneyOf(text)).toEqual({ error: "จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง" });
  });
});

describe("deposit default (P-2, P-3)", () => {
  it("per head × headcount, or 0.00 when the venue has none", () => {
    expect(depositDefault("100.00", 6)).toBe("600.00");
    expect(depositDefault(null, 6)).toBe("0.00");
    expect(depositHint("100.00", 6)).toBe("ค่าเริ่ม ฿100 × 6 คน = ฿600.00 · ใส่ 0 ได้ (เพื่อน / ลูกค้าประจำ)");
    expect(depositHint("250.50", 40)).toBe("ค่าเริ่ม ฿250.50 × 40 คน = ฿10,020.00 · ใส่ 0 ได้ (เพื่อน / ลูกค้าประจำ)");
    expect(depositHint(null, 6)).toBe("ร้านยังไม่ได้ตั้งมัดจำต่อคน · ใส่ 0 ได้");
  });

  it("one text per row kind", () => {
    expect(rowDepositText(D, "100.00")).toBe("ค่าเริ่ม ฿600");
    expect(rowDepositText(D, null)).toBe("ไม่เก็บมัดจำ");
    expect(rowDepositText(H, "100.00")).toBe("—");
    expect(rowDepositText(byGuest("คุณบี"), "100.00")).toBe("มัดจำ ฿600 จ่ายแล้ว");
  });
});

describe("confirm request form (P-3)", () => {
  it("defaults: no table, release 90 minutes after the start, the per-head deposit", () => {
    expect(confirmValues(D, "100.00")).toEqual({ tableSeatIds: [], release: "22:30", deposit: "600.00" });
  });

  it("builds the body; an earlier clock is the next day; empty release is null", () => {
    expect(toConfirmBody(D, { tableSeatIds: [T6], release: "22:30", deposit: "600" })).toEqual({
      body: { tableSeatIds: [T6], releaseAt: "2026-12-10T22:30:00+07:00", depositAmount: "600.00" },
    });
    const late = toConfirmBody(D, { tableSeatIds: [T6], release: "01:00", deposit: "0" });
    expect(late).toEqual({ body: { tableSeatIds: [T6], releaseAt: "2026-12-11T01:00:00+07:00", depositAmount: "0.00" } });
    const open = toConfirmBody(D, { tableSeatIds: [T6], release: null, deposit: "0" });
    expect("body" in open && open.body.releaseAt).toBeNull();
  });

  it("inline messages for each field", () => {
    expect(toConfirmBody(D, { tableSeatIds: [], release: "21:00", deposit: "abc" })).toEqual({
      errors: {
        tableSeatIds: "กรุณาเลือกโต๊ะอย่างน้อย 1 โต๊ะ",
        release: "เวลาปล่อยโต๊ะต้องหลังเวลาจอง",
        deposit: "จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง",
      },
    });
  });

  it("busy hint values: the request's start with the chosen release", () => {
    expect(busyValues(D, { tableSeatIds: [T6], release: "22:30", deposit: "600.00" })).toMatchObject({
      date: "2026-12-10",
      start: "21:00",
      release: "22:30",
      tableSeatIds: [T6],
    });
  });

  it("info line: วันนี้ on today's business date, the date otherwise, the note quoted", () => {
    expect(requestInfo(D, NOW, "06:00")).toBe("คำขอจากเว็บ · วันนี้ 21:00 · 081-222-3333");
    expect(requestInfo(byGuest("คุณยู"), NOW, "06:00")).toBe('คำขอจากเว็บ · 19 ธ.ค. 20:00 · 081-444-5555 · "ขอนั่งใกล้เวที"');
  });
});

describe("whole bar (P-5, P-6)", () => {
  it("title, info and money body", () => {
    expect(wholeBarTitle(H)).toBe("ยืนยันเหมาร้าน · ส. 26 ธ.ค.");
    expect(wholeBarInfo(H)).toBe("คุณเอช · งานเลี้ยงบริษัท 25 คน · 19:00–02:00 · คำขอจากเว็บ");
    expect(toWholeBarBody({ fee: "5,000", deposit: "3000" })).toEqual({ body: { feeAmount: "5000.00", depositAmount: "3000.00" } });
    expect(toWholeBarBody({ fee: "", deposit: "" })).toEqual({ errors: { fee: "ใส่จำนวนเงิน (0 ได้)", deposit: "ใส่จำนวนเงิน (0 ได้)" } });
  });

  it("night range: 12 h before the start to 1 min after the end", () => {
    expect(nightRange(H)).toEqual({ from: "2026-12-26T00:00:00.000Z", to: "2026-12-26T19:01:00.000Z" });
  });

  it("overlaps: booked / arrived rows meeting [start, end], both ends counted", () => {
    expect(nightOverlaps(H, rows).map((row) => row.guestName)).toEqual(["คุณพี", "คุณคิว"]);
    const atEnd = { ...byGuest("คุณคิว"), id: "c0000000-0000-4000-8000-000000000001", startsAt: "2026-12-26T19:00:00.000Z", releaseAt: null };
    const declined = { ...byGuest("คุณพี"), status: "declined" as const };
    expect(nightOverlaps(H, [atEnd, declined]).map((row) => row.id)).toEqual([atEnd.id]);
    const v = byGuest("คุณวี");
    expect(wholeBarBlocked(nightOverlaps(v, rows))).toBe(true);
  });

  it("overlap items: seat rows with their deposit, server-only entries without buttons", () => {
    const items = overlapItems(nightOverlaps(H, rows), [
      { id: byGuest("คุณพี").id, guestName: "คุณพี", startsAt: byGuest("คุณพี").startsAt, seats: ["T4"] },
      { id: "c0000000-0000-4000-8000-000000000002", guestName: "คุณแซด", startsAt: "2026-12-26T13:30:00.000Z", seats: ["T1"] },
    ]);
    expect(items.map(({ head, detail, actionable }) => [head, detail, actionable?.guestName ?? null])).toEqual([
      ["19:30 · คุณพี", "T4 · มัดจำ ฿400 จ่ายแล้ว", "คุณพี"],
      ["21:00 · คุณคิว", "C1 + C2 · ไม่เก็บมัดจำ", "คุณคิว"],
      ["20:30 · คุณแซด", "T1", null],
    ]);
  });

  it("cleared text and button labels", () => {
    expect(clearedText([], 2)).toBeNull();
    expect(clearedText(["ยกเลิก คุณพี"], 1)).toBe("ยกเลิก คุณพี แล้ว · เหลือ 1 รายการ");
    expect(clearedText(["ยกเลิก คุณพี", "ย้าย คุณคิว"], 0)).toBe("จัดการครบแล้ว: ยกเลิก คุณพี · ย้าย คุณคิว — ยืนยันเหมาร้านได้");
    expect([wholeBarButton(2, false), wholeBarButton(2, true), wholeBarButton(0, true)]).toEqual([
      "ยืนยันเหมาร้าน (เหลือ 2 รายการ)",
      "ยืนยัน (เหลือ 2)",
      "ยืนยันเหมาร้าน",
    ]);
  });
});

describe("refusals (P-5, P-7)", () => {
  const conflict = (data: unknown) => new ApiError(409, "RESERVATION_CONFLICT", "ช่วงเวลานี้มีการจองหรืออีเวนต์อยู่แล้ว", data);

  it("seat confirm / decline", () => {
    expect(requestRefusal(new ApiError(409, "RESERVATION_NOT_OPEN", "x", { reason: "not_pending" }), D).kind).toBe("taken");
    expect(requestRefusal(new ApiError(409, "RESERVATION_CONFLICT", "x", null), byGuest("คุณยู"))).toEqual({
      kind: "notice",
      notice: { tone: "danger", title: "ยืนยันไม่ได้ — ช่วงเวลานี้มีงานเหมาร้าน", body: "ส. 19 ธ.ค. ยืนยันเหมาร้านแล้ว · กด ปฏิเสธ แล้วแจ้งลูกค้าให้เลือกวันอื่น" },
    });
    expect(requestRefusal(new ApiError(400, "VALIDATION_ERROR", "ขยายเวลาปล่อยโต๊ะได้ไม่เกิน 12 ชั่วโมงหลังเวลาจอง", null), D)).toEqual({
      kind: "notice",
      notice: { tone: "danger", title: "ขยายเวลาปล่อยโต๊ะได้ไม่เกิน 12 ชั่วโมงหลังเวลาจอง", body: null },
    });
    expect(requestRefusal(new Error("offline"), D)).toEqual({ kind: "notice", notice: { tone: "danger", title: "บันทึกไม่สำเร็จ — ลองอีกครั้ง", body: null } });
    expect(requestRefusal(new ApiError(403, "FORBIDDEN", "x", { missing: ["reservation:write"] }), D)).toEqual({ kind: "silent" });
  });

  it("whole bar: ticketed, whole-bar conflict, bookings in the way", () => {
    expect(wholeBarRefusal(conflict({ overlapping: [] }))).toMatchObject({ kind: "blocked", notice: { title: "ยืนยันไม่ได้ — มีอีเวนต์ขายตั๋วในช่วงนี้" } });
    const wholeBar = { id: "c0000000-0000-4000-8000-000000000003", guestName: "คุณเจ", startsAt: "2026-12-19T12:00:00.000Z", seats: [] };
    expect(wholeBarRefusal(conflict({ overlapping: [wholeBar] }))).toMatchObject({ kind: "blocked", notice: { title: "มีงานเหมาร้านที่ยืนยันแล้วในช่วงนี้" } });
    const seat = { ...wholeBar, guestName: "คุณพี", seats: ["T4"] };
    expect(wholeBarRefusal(conflict({ overlapping: [seat] }))).toEqual({ kind: "overlaps", entries: [seat] });
    expect(wholeBarRefusal(conflict(null))).toEqual({ kind: "notice", notice: { tone: "danger", title: "ช่วงเวลานี้มีการจองหรืออีเวนต์อยู่แล้ว", body: null } });
  });
});
