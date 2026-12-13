import type { ExpenseCategory, ExpenseRow, RecurringExpense } from "@bar/contracts";
import { expect, test } from "vitest";
import { countCategories, listedTotal } from "./counts";

const category = (id: string): ExpenseCategory => ({ id, name: id, sortOrder: 1, isActive: true, isSystem: false });
const row = (categoryId: string): ExpenseRow => ({
  source: "manual", sourceRef: `${categoryId}-r`, categoryId, categoryName: categoryId, categoryDeleted: false,
  amount: "1.00", incurredOn: "2026-11-01", label: null,
});
const template = (categoryId: string, status: RecurringExpense["status"]): RecurringExpense => ({
  id: `${categoryId}-${status}`, categoryId, categoryName: categoryId, name: "t", amount: "1.00", activeFrom: "2026-01-01", activeUntil: null, status,
});

test("counts rows per listed category and open templates only; the total skips unlisted categories", () => {
  const counted = countCategories([category("a"), category("b")], [row("a"), row("a"), row("gone")], [template("a", "active"), template("a", "ended"), template("b", "upcoming")]);
  expect(counted.map(({ category: c, expenses, templates }) => [c.id, expenses, templates])).toEqual([["a", 2, 1], ["b", 0, 1]]);
  expect(listedTotal(counted)).toBe(2);
});
