import { describe, expect, it } from "vitest";
import { businessInstant, rangeBounds } from "./range";

const now = new Date("2026-12-10T12:56:00Z"); // พฤ. 10 ธ.ค. 19:56 Bangkok

describe("rangeBounds (P-2)", () => {
  it("วันนี้ / 7 วัน / เดือนนี้ from the business day and cut-off", () => {
    expect(rangeBounds("today", now, "06:00")).toEqual({ date: "2026-12-10", from: "2026-12-10T06:00:00+07:00", to: "2026-12-11T06:00:00+07:00" });
    expect(rangeBounds("week", now, "06:00")).toMatchObject({ from: "2026-12-10T06:00:00+07:00", to: "2026-12-17T06:00:00+07:00" });
    expect(rangeBounds("month", now, "06:00")).toMatchObject({ from: "2026-12-01T06:00:00+07:00", to: "2027-01-01T06:00:00+07:00" });
  });

  it("after midnight but before the cut-off it is still yesterday's business day", () => {
    const late = new Date("2026-12-10T20:30:00Z"); // 11 ธ.ค. 03:30 Bangkok
    expect(rangeBounds("today", late, "06:00").from).toBe("2026-12-10T06:00:00+07:00");
  });

  it("a month never exceeds the API's 31 days", () => {
    const { from, to } = rangeBounds("month", new Date("2027-01-31T12:00:00Z"), "06:00");
    expect((Date.parse(to) - Date.parse(from)) / 86_400_000).toBeLessThanOrEqual(31);
  });

  it("formats a business date + cut-off as a +07:00 instant", () => {
    expect(businessInstant("2026-12-10", "06:00")).toBe("2026-12-10T06:00:00+07:00");
  });
});
