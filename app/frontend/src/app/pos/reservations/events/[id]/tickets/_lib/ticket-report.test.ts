import type { TicketReport } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { ticketReportFixture } from "@/mocks/ticket-door";
import { buyerRows, holdLines, isBeforeStart, reportTitle, ticketTiles } from "./ticket-report";

// BRIEF-147 P-7.
const report = ticketReportFixture;
const details = (value: TicketReport, before = false) => ticketTiles(value, before).map((tile) => tile.detail?.text ?? null);
const values = (value: TicketReport) => ticketTiles(value, false).map((tile) => tile.value.text);

describe("ticketTiles", () => {
  it("shows sold out, the attendance rate and the income per price", () => {
    expect(values(report)).toEqual(["80", "73", "7", "฿22,500.00"]);
    expect(details(report)).toEqual(["จาก 80 ที่ · เต็ม", "91.3 %", null, "30 × ฿250.00 + 50 × ฿300.00"]);
    expect(ticketTiles(report, false)[0]!.detail?.tone).toBe("up");
  });

  it("is not full below capacity, and dashes an unknown capacity", () => {
    expect(ticketTiles({ ...report, sold: 79 }, false)[0]!.detail).toEqual({ text: "จาก 80 ที่", tone: undefined });
    expect(details({ ...report, capacity: null })[0]).toBe("—");
  });

  it("says the event has not started instead of a rate", () => {
    expect(details({ ...report, checkedIn: 0, notArrived: 80 }, true)[1]).toBe("ยังไม่เริ่ม");
  });

  it("dashes every detail with no sales", () => {
    const empty = { ...report, sold: 0, checkedIn: 0, notArrived: 0, revenue: "0.00", revenueByPrice: [], buyers: [] };
    expect(details(empty)).toEqual(["จาก 80 ที่", "—", "—", "—"]);
  });
});

describe("rows", () => {
  it("formats the paid time in Bangkok and masks the phone", () => {
    const rows = buyerRows(report);
    expect(rows[0]).toMatchObject({ phone: "•••• 4421", paid: "10 ธ.ค. 21:03", checkedIn: "1 / 2" });
    expect(rows[3]).toMatchObject({ name: "คุณจอย", paid: "5 ธ.ค. 09:15 · early bird" });
    expect(rows[4]!.phone).toBe("ลบแล้ว (PDPA)");
  });

  it("sums up the holds in five lines", () => {
    expect(holdLines(report).map((line) => `${line.label}: ${line.value}`)).toEqual([
      "ถือที่ทั้งหมด: 41",
      "ชำระแล้ว (รวมสลิปช้า 2): 30 (80 ใบ)",
      "หมดเวลา ไม่ชำระ: 10",
      "ในนั้น สลิปช้า — ออกตั๋วได้: 2",
      "สลิปช้า — เต็ม (คืนเงินนอกระบบ): 1",
    ]);
  });
});

describe("header", () => {
  it("names the event once the list is in, and is not before while it is loading", () => {
    expect(reportTitle(undefined)).toBe("ตั๋ว");
    expect(reportTitle("Vinyl Night vol.3")).toBe("ตั๋ว · Vinyl Night vol.3");
    const now = Date.parse("2026-12-12T11:30:00Z");
    expect(isBeforeStart("2026-12-12T13:00:00.000Z", now)).toBe(true);
    expect(isBeforeStart("2026-12-12T11:00:00.000Z", now)).toBe(false);
    expect(isBeforeStart(undefined, now)).toBe(false);
  });
});
