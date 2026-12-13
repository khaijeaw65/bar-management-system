import { describe, expect, it } from "vitest";
import { historyFixture } from "@/mocks/shift-fixture";
import { applyFilter, closedOnly, filterCounts, historyRow, rangeDates, reviewOf } from "./history";

const items = historyFixture().map((entry) => entry.item);
const closed = closedOnly(items);

describe("history rules (BRIEF-133 AC 5–6)", () => {
  it("a range of n days ends today and starts n − 1 days before", () => {
    expect(rangeDates("2026-12-10", 30)).toEqual({ from: "2026-11-11", to: "2026-12-10" });
    expect(rangeDates("2026-12-10", 7)).toEqual({ from: "2026-12-04", to: "2026-12-10" });
    expect(rangeDates("2026-12-10", 90)).toEqual({ from: "2026-09-12", to: "2026-12-10" });
  });

  it("drops the open shift and counts the chips over the closed ones", () => {
    expect(items).toHaveLength(6);
    expect(closed).toHaveLength(5);
    expect(filterCounts(closed)).toEqual({ all: 5, pending: 2, unchecked: 1 });
    expect(filterCounts([])).toEqual({ all: 0, pending: 0, unchecked: 0 });
  });

  it("filters single-select, keeping the newest-first order", () => {
    expect(applyFilter(closed, "pending").map((item) => item.businessDate)).toEqual(["2026-12-09", "2026-12-07"]);
    expect(applyFilter(closed, "unchecked").map((item) => item.businessDate)).toEqual(["2026-12-09"]);
    expect(applyFilter(closed, "all")).toHaveLength(5);
  });

  it("row copy: date, shift, span, total, status and its sub-line", () => {
    const [d9, d8, d7] = closed;
    if (!d9 || !d8 || !d7) throw new Error("fixture rows missing");
    expect(historyRow(d9)).toEqual({
      date: "9 ธ.ค.",
      shift: "กะ 18:00",
      span: "18:00 → 02:10 · ปิดโดย Beam",
      total: "฿20,200.00",
      isReviewed: false,
      status: "รอตรวจทาน",
      sub: "ยังไม่ตรวจ 1",
    });
    expect(historyRow(d8)).toMatchObject({ status: "ตรวจทานแล้ว", sub: "โดย เจ้าของ 9 ธ.ค.", span: "18:00 → 01:40 · ปิดโดย แนน" });
    expect(historyRow(d7)).toMatchObject({ status: "รอตรวจทาน", sub: "" });
  });

  it("a review stamp needs its reviewer", () => {
    expect(reviewOf({ reviewedAt: null, reviewedByName: null })).toBeNull();
    expect(reviewOf({ reviewedAt: "2026-12-09T02:14:00.000Z", reviewedByName: "เจ้าของ" })).toEqual({ at: "2026-12-09T02:14:00.000Z", by: "เจ้าของ" });
    expect(() => reviewOf({ reviewedAt: "2026-12-09T02:14:00.000Z", reviewedByName: null })).toThrow();
  });
});
