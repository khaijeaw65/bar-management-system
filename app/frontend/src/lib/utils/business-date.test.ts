import { expect, test } from "vitest";
import { addDays, businessToday, formatDateRange, formatShortDateTime } from "./business-date";

test("business day follows the venue cut-off in Bangkok time", () => {
  expect(businessToday(new Date("2026-10-22T22:59:00Z"), "06:00")).toBe("2026-10-22"); // 05:59 on 23 Oct
  expect(businessToday(new Date("2026-10-22T23:00:00Z"), "06:00")).toBe("2026-10-23"); // 06:00
  expect(businessToday(new Date("2026-10-22T19:30:00Z"), "02:30")).toBe("2026-10-23"); // 02:30
});

test("addDays crosses months and years", () => {
  expect(addDays("2026-12-01", -6)).toBe("2026-11-25");
  expect(addDays("2026-12-28", 6)).toBe("2027-01-03");
});

test("date ranges shorten inside one month (P-5)", () => {
  expect(formatDateRange("2026-12-06", "2026-12-12")).toBe("6–12 ธ.ค.");
  expect(formatDateRange("2026-11-28", "2026-12-04")).toBe("28 พ.ย.–4 ธ.ค.");
  expect(formatDateRange("2026-11-08", "2026-11-08")).toBe("8 พ.ย.");
});

test("open times read in Bangkok, 24 h", () => {
  expect(formatShortDateTime("2026-11-08T11:05:00.000Z")).toBe("8 พ.ย. 18:05");
  expect(formatShortDateTime("2026-11-08T17:30:00.000Z")).toBe("9 พ.ย. 00:30");
});
