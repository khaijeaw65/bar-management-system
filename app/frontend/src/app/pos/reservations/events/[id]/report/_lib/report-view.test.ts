import type { EventReport } from "@bar/contracts";
import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { reportSeed } from "@/mocks/events";
import { reportAlerts, reportRefusal, reportTiles, reportTitle, summaryRows, weekRows, weeksHeading } from "./report-view";

const JAZZ_ID = "e1000000-0000-4000-8000-000000000006";
const jazz = reportSeed().find((report) => report.eventId === JAZZ_ID && report.baseline.average !== null)!;
const noBaseline = reportSeed().find((report) => report.eventId === JAZZ_ID && report.baseline.average === null)!;
const two = reportSeed().find((report) => report.baseline.weeksUsed === 2)!;

const texts = (report: EventReport) => reportTiles(report).map((tile) => [tile.label, tile.value.text, tile.detail?.text ?? null]);

describe("report title (P-2)", () => {
  it("adds the event title and the day as they become known", () => {
    expect(reportTitle(undefined, undefined)).toBe("รายงาน");
    expect(reportTitle("Live jazz", undefined)).toBe("รายงาน");
    expect(reportTitle(undefined, jazz.startsAt)).toBe("รายงาน · ศ. 4 ธ.ค.");
    expect(reportTitle("Live jazz", jazz.startsAt)).toBe("รายงาน · Live jazz ศ. 4 ธ.ค.");
  });
});

describe("tiles (P-3, P-4)", () => {
  it("shows the board numbers, with a plus on the difference and none on the net", () => {
    expect(texts(jazz)).toEqual([
      ["ยอดช่วงงาน", "฿38,400.00", "ศ. 4 ธ.ค. 21:00–02:00"],
      ["ฐาน (เฉลี่ย 4 สัปดาห์)", "฿29,100.00", "ศุกร์ปกติ"],
      ["เทียบฐาน", "+32.0 %", "+฿9,300.00"],
      ["หลังหักค่านักดนตรี", "฿6,300.00", "ค่านักดนตรี ฿3,000.00"],
    ]);
    expect(reportTiles(jazz)[2]!.detail?.tone).toBe("up");
    expect(reportTiles(jazz)[3]!.value.tone).toBe("up");
  });

  it("prints a real minus sign and the down tone below the baseline", () => {
    const tiles = reportTiles(two);
    expect(tiles[2]!.value.text).toBe("−12.4 %");
    expect(tiles[2]!.detail).toEqual({ text: "−฿2,550.00", tone: "down" });
    expect(tiles[3]!.value).toEqual({ text: "−฿2,550.00", tone: "down" });
  });

  it("is neutral and unsigned at zero", () => {
    const even = { ...jazz, vsBaseline: "0.00", vsBaselinePercent: "0.0", netAfterPerformer: "0.00" };
    const tiles = reportTiles(even);
    expect(tiles[2]!.value.text).toBe("0.0 %");
    expect(tiles[2]!.detail).toEqual({ text: "฿0.00", tone: "neutral" });
    expect(tiles[3]!.value).toEqual({ text: "฿0.00", tone: "neutral" });
  });

  it("shows dashes without a baseline", () => {
    expect(texts(noBaseline).slice(1)).toEqual([
      ["ฐาน", "—", null],
      ["เทียบฐาน", "—", null],
      ["หลังหักค่านักดนตรี", "—", null],
    ]);
  });
});

describe("weeks and summary (P-3, P-4)", () => {
  it("lists the weeks oldest first and says why one is skipped", () => {
    expect(weekRows(jazz).map((row) => [row.label, row.revenue])).toEqual([
      ["ศ. 30 ต.ค.", "฿27,800.00"],
      ["ศ. 6 พ.ย.", "฿30,200.00"],
      ["ศ. 13 พ.ย.", "฿31,400.00"],
      ["ศ. 20 พ.ย. — ข้าม (มีอีเวนต์)", null],
      ["ศ. 27 พ.ย.", "฿27,000.00"],
    ]);
    expect(weekRows(two)[0]!.label).toBe("อา. 4 ต.ค. — ข้าม (ก่อนเริ่มขาย)");
  });

  it("drops the week count when no week is usable", () => {
    expect(weeksHeading(jazz)).toEqual({ title: "ฐานเทียบ: ศุกร์ปกติ 4 สัปดาห์ล่าสุด (ไม่มีอีเวนต์)", window: "ช่วงเวลาเดียวกัน 21:00–02:00" });
    expect(weeksHeading(noBaseline).title).toBe("ฐานเทียบ: ศุกร์ปกติ (ไม่มีอีเวนต์)");
  });

  it("sums to the net, or stops at the fee without a baseline", () => {
    expect(summaryRows(jazz).map((row) => `${row.label} ${row.value}`)).toEqual([
      "ยอดช่วงงาน ฿38,400.00",
      "− ฐานเฉลี่ย −฿29,100.00",
      "− ค่านักดนตรี −฿3,000.00",
      "ส่วนเพิ่มสุทธิ ฿6,300.00",
    ]);
    expect(summaryRows(noBaseline).map((row) => row.label)).toEqual(["ยอดช่วงงาน", "− ค่านักดนตรี"]);
  });
});

describe("alerts (P-4, P-5)", () => {
  it("has none for a final report on 4 weeks", () => {
    expect(reportAlerts(jazz)).toEqual([]);
  });

  it("warns first, then explains the short baseline", () => {
    const alerts = reportAlerts({ ...two, final: false, openBills: 0 });
    expect(alerts.map((alert) => [alert.status, alert.title])).toEqual([
      ["warning", "ตัวเลขยังไม่สุดท้าย"],
      ["accent", "ใช้ 2 สัปดาห์ที่มี"],
    ]);
    expect(alerts[0]!.body).toBe("อีเวนต์ยังไม่จบ — ตัวเลขอัปเดตเมื่อจบงานและปิดบิลครบ");
    expect(alerts[1]!.body).toBe("ร้านมีอาทิตย์ปกติ (ไม่มีอีเวนต์) แค่ 2 สัปดาห์ — ฐานจะแม่นขึ้นเมื่อครบ 4");
  });

  it("counts the open bills", () => {
    expect(reportAlerts({ ...jazz, final: false, openBills: 3 })[0]!.body).toBe("มีบิลช่วงงานที่ยังไม่ปิด 3 บิล — ตัวเลขอัปเดตเมื่อปิดบิลครบ");
  });
});

describe("refusals (P-6)", () => {
  const refused = (status: number, code: string, data: unknown) => reportRefusal(new ApiError(status, code, "x", data));

  it("names the reason of an unavailable report", () => {
    expect(refused(409, "EVENT_REPORT_UNAVAILABLE", { reason: "not_started" })).toEqual({
      title: "ยังดูรายงานอีเวนต์นี้ไม่ได้",
      reason: "อีเวนต์ยังไม่เริ่ม",
    });
  });

  it("says the event is missing on a 404", () => {
    expect(refused(404, "NOT_FOUND", null)).toEqual({ title: "ไม่พบอีเวนต์", reason: null });
  });

  it("leaves everything else to the load error", () => {
    expect(refused(500, "INTERNAL_ERROR", null)).toBeNull();
    expect(refused(409, "EVENT_REPORT_UNAVAILABLE", { reason: "other" })).toBeNull();
    expect(reportRefusal(new Error("offline"))).toBeNull();
  });
});
