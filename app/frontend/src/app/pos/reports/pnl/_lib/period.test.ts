import { describe, expect, it } from "vitest";
import { choosePeriod, compareBadge, periodOptions, spanName } from "./period";

const TODAY = "2026-12-10";
const choose = (query: string) => choosePeriod(new URLSearchParams(query), TODAY);

describe("P&L period (BRIEF-135 P-3, P-7, P-8, P-10)", () => {
  it("defaults to this month, and opens BRIEF-134's ?month", () => {
    expect(choose("")).toEqual({ period: "month", date: "2026-12-01" });
    expect(choose("month=2026-11")).toEqual({ period: "month", date: "2026-11-01" });
  });

  it("a date outside the picker's options falls back to today's period", () => {
    expect(choose("period=day&date=2026-12-09")).toEqual({ period: "day", date: "2026-12-09" });
    expect(choose("period=day&date=2026-12-11")).toEqual({ period: "day", date: TODAY });
    expect(choose("period=month&date=2025-11-01")).toEqual({ period: "month", date: "2026-12-01" });
    expect(choose("period=year&date=nonsense")).toEqual({ period: "year", date: "2026-01-01" });
    expect(choose("period=week&date=2026-12-09")).toEqual({ period: "month", date: "2026-12-01" });
  });

  it("offers 31 days, 13 months and 3 years, newest first", () => {
    const days = periodOptions("day", TODAY);
    expect(days).toHaveLength(31);
    expect(days[0]).toEqual({ value: TODAY, label: "พฤ. 10 ธ.ค. (วันนี้)" });
    expect(days[1]).toEqual({ value: "2026-12-09", label: "พ. 9 ธ.ค." });
    expect(periodOptions("month", TODAY)).toHaveLength(13);
    expect(periodOptions("year", TODAY).map((option) => option.label)).toEqual(["2569 (ปีนี้)", "2568", "2567"]);
  });

  it("names what a period is compared with and what it spans", () => {
    expect(compareBadge(choose("month=2026-11"), TODAY, "10:00")).toBe("เทียบ ต.ค. 2569");
    expect(compareBadge(choose(""), TODAY, "10:00")).toBe("เทียบ พ.ย. 1–10");
    expect(compareBadge(choose("period=day&date=2026-12-10"), TODAY, "10:00")).toBe("เทียบ พฤ. ที่แล้ว (ถึง 10:00)");
    expect(compareBadge(choose("period=year&date=2026-01-01"), TODAY, "10:00")).toBe("เทียบ 2568 ช่วงเดียวกัน");
    expect(spanName(choose("period=day&date=2026-12-10"), TODAY, "10:00")).toBe("วันนี้ (ถึง 10:00)");
    expect(spanName(choose(""), TODAY, "10:00")).toBe("ธ.ค. (ถึงวันนี้)");
    expect(spanName(choose("period=year&date=2026-01-01"), TODAY, "10:00")).toBe("ปี 2569 (ถึง 10 ธ.ค.)");
  });
});
