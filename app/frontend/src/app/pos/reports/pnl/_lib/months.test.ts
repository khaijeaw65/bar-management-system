import { expect, test } from "vitest";
import { firstMonthOptions, formatMonth, formatMonthName, formatMonthRange, formatThaiDate, isMonth, pastMonthOptions, shiftMonth } from "./months";

test("labels use the Thai short month and the Buddhist year", () => {
  expect(formatMonth("2026-11")).toBe("พ.ย. 2569");
  expect(formatMonth("2027-01")).toBe("ม.ค. 2570");
});

test("months shift across years", () => {
  expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  expect(shiftMonth("2026-12", -12)).toBe("2025-12");
});

test("the month select lists this month and the 12 before it, newest first (P-2)", () => {
  const options = pastMonthOptions("2026-12");
  expect(options).toHaveLength(13);
  expect(options.slice(0, 2)).toEqual([
    { value: "2026-12", label: "ธ.ค. 2569 (เดือนนี้)" },
    { value: "2026-11", label: "พ.ย. 2569" },
  ]);
  expect(options.at(-1)).toEqual({ value: "2025-12", label: "ธ.ค. 2568" });
});

test("the first month of a recurring cost is this month or the next 2 (P-5)", () => {
  expect(firstMonthOptions("2026-12").map((entry) => entry.label)).toEqual(["ธ.ค. 2569 (เดือนนี้)", "ม.ค. 2570", "ก.พ. 2570"]);
});

test("only YYYY-MM is a month", () => {
  expect(isMonth("2026-11")).toBe(true);
  expect(isMonth("2026-13")).toBe(false);
  expect(isMonth("x")).toBe(false);
});

test("a date reads day, Thai short month and Buddhist year", () => {
  expect(formatThaiDate("2026-11-30")).toBe("30 พ.ย. 2569");
  expect(formatThaiDate("2026-12-01")).toBe("1 ธ.ค. 2569");
});

test("month ranges drop the first year when both are in one year", () => {
  expect(formatMonthName("2026-11")).toBe("พ.ย.");
  expect(formatMonthRange("2026-02", "2026-11")).toBe("ก.พ.–พ.ย. 2569");
  expect(formatMonthRange("2025-12", "2026-11")).toBe("ธ.ค. 2568–พ.ย. 2569");
  expect(formatMonthRange("2026-11", "2026-11")).toBe("พ.ย. 2569");
});
