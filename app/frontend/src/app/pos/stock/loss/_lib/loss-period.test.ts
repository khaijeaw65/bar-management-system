import { describe, expect, it } from "vitest";
import { lossQuery, periodSearch, periodText, rangeError, readPeriod } from "./loss-period";

const TODAY = "2026-12-12";
const read = (search: string) => readPeriod(new URLSearchParams(search));

describe("loss period (P-6)", () => {
  it("defaults to 7 วันล่าสุด with no query; the text is today − 6 … today", () => {
    const period = read("");
    expect(period).toEqual({ kind: "7d", from: null, to: null, flagged: false });
    expect(lossQuery(period, TODAY, true)).toEqual({});
    expect(periodText(period, TODAY)).toBe("6–12 ธ.ค.");
  });

  it("เดือนนี้ runs from the 1st to today; ต้องดู adds flagged=true", () => {
    const period = read("?period=month&flagged=1");
    expect(lossQuery(period, TODAY, true)).toEqual({ from: "2026-12-01", to: TODAY, flagged: "true" });
    expect(lossQuery(period, TODAY, false)).toEqual({ from: "2026-12-01", to: TODAY });
    expect(periodSearch(period)).toBe("?period=month&flagged=1");
  });

  it("a custom range round-trips; an invalid one in the URL falls back to the default", () => {
    const period = read("?period=custom&from=2026-11-28&to=2026-12-04");
    expect(periodSearch(period)).toBe("?period=custom&from=2026-11-28&to=2026-12-04");
    expect(periodText(period, TODAY)).toBe("28 พ.ย.–4 ธ.ค.");
    expect(read("?period=custom&from=2026-01-01&to=2026-06-01").kind).toBe("7d");
  });

  it("validates before any request", () => {
    expect(rangeError("2026-12-05", "2026-12-04")).toBe("วันสิ้นสุดต้องไม่ก่อนวันเริ่มต้น");
    expect(rangeError("2026-01-01", "2026-06-01")).toBe("ช่วงเวลาต้องไม่เกิน 92 วัน");
    expect(rangeError("2026-09-12", "2026-12-12")).toBeNull(); // 92 days
  });
});
