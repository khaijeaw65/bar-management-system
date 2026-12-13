import type { Reservation } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { reservationSeed } from "@/mocks/reservations";
import { depositText, filterCounts, releaseText, resolveRows, shortBaht, statusChip, timeText, visibleRows, whereText } from "./rows";

const now = Date.parse("2026-12-10T19:56:00+07:00");
const seed = reservationSeed();
const guest = (name: string): Reservation => {
  const found = seed.find((row) => row.guestName === name);
  if (!found) throw new Error(name);
  return found;
};

describe("rows (P-3)", () => {
  it("chip counts and order for วันนี้", () => {
    const day = seed.filter((row) => Date.parse(row.startsAt) < Date.parse("2026-12-11T06:00:00+07:00"));
    expect(filterCounts(day)).toEqual({ all: 7, requested: 1, booked: 5, arrived: 1, resolve: 0 });
    expect(visibleRows(day, "all", now).map((row) => row.guestName)).toEqual(["คุณเอฟ", "คุณบี", "คุณอี", "คุณเอ", "คุณซี", "คุณจี", "คุณดี"]);
    expect(visibleRows(day, "requested", now).map((row) => row.guestName)).toEqual(["คุณดี"]);
  });

  it("time, release and where texts", () => {
    expect(timeText(guest("คุณเอฟ"), false)).toBe("19:00");
    expect(timeText(guest("คุณเอฟ"), true)).toBe("10 ธ.ค. 19:00");
    expect(releaseText(guest("คุณเอฟ"))).toBe("ปล่อย 19:45");
    expect(releaseText(guest("คุณเอช"))).toBe("ถึง 02:00");
    expect(releaseText(guest("คุณดี"))).toBe("");
    expect(whereText(guest("คุณบี"))).toBe("T2 + T3");
    expect(whereText(guest("คุณดี"))).toBe("ยังไม่จัดโต๊ะ");
    expect(whereText(guest("คุณเอช"))).toBe("งานเลี้ยงบริษัท");
    expect(whereText({ ...guest("คุณเอช"), note: null })).toBe("ทั้งร้าน");
  });

  it("deposit and status chips", () => {
    expect(depositText(guest("คุณบี"))).toBe("มัดจำ ฿600 จ่ายแล้ว");
    expect(depositText(guest("คุณซี"))).toBe("มัดจำ ฿200 รอสลิป");
    expect(depositText(guest("คุณจี"))).toBe("ไม่เก็บมัดจำ");
    expect(shortBaht("1250.50")).toBe("1,250.50");
    expect(statusChip(guest("คุณเอ"))).toEqual({ label: "จองแล้ว", tone: "info" });
    expect(statusChip(guest("คุณอี"))).toEqual({ label: "มาแล้ว", tone: "success" });
    expect(statusChip(guest("คุณดี"))).toEqual({ label: "รอยืนยัน", tone: "warning" });
    expect(statusChip(guest("คุณเอช"))).toEqual({ label: "รอเจ้าของติดต่อกลับ", tone: "warning" });
  });
});

describe("rows — รอคืน / ริบ (BRIEF-136 P-7)", () => {
  const w6 = reservationSeed(false, false, true);
  const named = (rows: Reservation[]) => rows.map((row) => row.guestName);

  it("counts cancelled bookings with paid money; the other chips keep counting listed rows only", () => {
    const day = w6.filter((row) => Date.parse(row.startsAt) < Date.parse("2026-12-11T06:00:00+07:00"));
    expect(filterCounts(day)).toEqual({ all: 7, requested: 1, booked: 5, arrived: 1, resolve: 1 });
    expect(filterCounts(w6).resolve).toBe(2);
    expect(named(resolveRows(w6))).toEqual(["คุณคิม", "คุณนก"]);
  });

  it("the resolve filter lists those rows by start; a cancelled row without paid money stays out", () => {
    expect(named(visibleRows(w6, "resolve", now))).toEqual(["คุณคิม", "คุณนก"]);
    expect(named(visibleRows(w6, "all", now))).not.toContain("คุณคิม");
    const kim = w6.find((row) => row.guestName === "คุณคิม");
    if (!kim) throw new Error("คุณคิม");
    expect(resolveRows([{ ...kim, depositStatus: "refunded" }])).toEqual([]);
    expect(statusChip(kim)).toEqual({ label: "ยกเลิกแล้ว", tone: "neutral" });
  });
});
