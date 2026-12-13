import type { RecurringExpense } from "@bar/contracts";
import { expect, test } from "vitest";
import { endedNote, inFilter, spanText } from "./status";

const row = (patch: Partial<RecurringExpense>): RecurringExpense => ({
  id: "r1", categoryId: "c1", categoryName: "ค่าเช่า", name: "ค่าเช่า", amount: "25000.00",
  activeFrom: "2026-01-01", activeUntil: null, status: "active", ...patch,
});

test("the span reads first month → last month, or ไม่มีกำหนด", () => {
  expect(spanText(row({}))).toBe("ม.ค. 2569 → ไม่มีกำหนด");
  expect(spanText(row({ activeUntil: "2026-12-31", status: "ended" }))).toBe("ม.ค. 2569 → ธ.ค. 2569");
});

test("an ended template says from when it stops counting", () => {
  expect(endedNote(row({ activeUntil: "2026-06-30", status: "ended" }))).toBe("ไม่นับตั้งแต่ ก.ค. 2569");
  expect(endedNote(row({}))).toBeNull();
});

test("the filters split by the API status (P-9)", () => {
  expect(inFilter(row({ status: "upcoming" }), "open")).toBe(true);
  expect(inFilter(row({ status: "ended" }), "open")).toBe(false);
  expect(inFilter(row({ status: "ended" }), "ended")).toBe(true);
});
