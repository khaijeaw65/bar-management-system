import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import {
  createExpense,
  createExpenseCategory,
  createRecurringExpense,
  deleteExpense,
  deleteExpenseCategory,
  endRecurringExpense,
  getExpenseCategories,
  getExpenses,
  getRecurringExpenses,
  updateExpense,
  updateExpenseCategory,
} from "@/lib/api/finance";
import { financeMockControls, resetFinance } from "./finance";
import { financeIds } from "./finance-fixture";

const { cat, tpl, exp } = financeIds;
const total = (rows: Array<{ amount: string }>) => rows.reduce((sum, row) => sum + Number(row.amount), 0);
const count = <T,>(rows: T[], pick: (row: T) => string) =>
  rows.reduce<Record<string, number>>((acc, row) => ({ ...acc, [pick(row)]: (acc[pick(row)] ?? 0) + 1 }), {});

// Clock: 10 ธ.ค. 2569 10:00 Bangkok, as the e2e.
vi.useFakeTimers({ now: new Date("2026-12-10T03:00:00Z"), toFake: ["Date"] });

afterEach(() => resetFinance());

// Every answer goes through the real client, so a mock that drifts from the contract fails its Zod parse here.
describe("finance mocks (BRIEF-134 P-3)", () => {
  it("พ.ย. 2569 = 30 rows / ฿242,700.00 with the board's source and category counts, newest first", async () => {
    const rows = await getExpenses({ month: "2026-11" });
    expect(rows).toHaveLength(30);
    expect(total(rows)).toBe(242_700);
    expect(count(rows, (row) => row.source)).toEqual({ manual: 9, recurring: 3, receipt: 12, event: 4, payroll: 2 });
    expect(count(rows, (row) => row.categoryName)).toEqual({
      ค่าเช่า: 1, ค่าแรง: 2, ค่าน้ำค่าไฟ: 1, ค่านักดนตรี: 4, ค่าซ่อม: 1, วัตถุดิบไม่นับสต็อก: 12, อื่นๆ: 9,
    });
    expect(rows[0]?.label).toBe("ค่าแรง รอบ 16–30 พ.ย.");
    expect(rows.slice(-3).map((row) => [row.source, row.incurredOn])).toEqual([
      ["recurring", "2026-11-01"],
      ["recurring", "2026-11-01"],
      ["recurring", "2026-11-01"],
    ]);
  });

  it("J1 save makes 31 rows / ฿245,500.00; edit and PIN delete", async () => {
    await createExpense({ categoryId: cat(3), amount: "2800.00", incurredOn: "2026-11-30", note: "ค่าน้ำ พ.ย." });
    const after = await getExpenses({ month: "2026-11" });
    expect([after.length, total(after)]).toEqual([31, 245_500]);

    await expect(updateExpense(exp(1), { categoryId: cat(3), amount: "16000.00", incurredOn: "2026-11-08", note: "ค่าไฟ ต.ค." })).resolves.toMatchObject({ amount: "16000.00" });
    await expect(updateExpense(exp(2), { categoryId: cat(3), amount: "1.00", incurredOn: "2026-11-12", note: null })).rejects.toMatchObject({ code: "EXPENSE_NOT_MANUAL" });
    await expect(createExpense({ categoryId: cat(6), amount: "1.00", incurredOn: "2026-11-01", note: null })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(deleteExpense(exp(1), "0000")).rejects.toMatchObject({ status: 422, code: "PIN_INVALID" });
    await expect(deleteExpense(exp(1), "1234")).resolves.toEqual({ ok: true });
    expect((await getExpenses({ month: "2026-11" })).some((row) => row.sourceRef === exp(1))).toBe(false);
  });

  it("listMode empty / error switch the month list only", async () => {
    financeMockControls.control({ kind: "listMode", mode: "empty" });
    expect(await getExpenses({ month: "2026-11" })).toEqual([]);
    financeMockControls.control({ kind: "listMode", mode: "error" });
    await expect(getExpenses({ month: "2026-11" })).rejects.toBeInstanceOf(ApiError);
    expect(await getExpenses({ categoryId: cat(5) })).toHaveLength(12);
  });

  it("recurring: statuses, add, end ends this month", async () => {
    const list = await getRecurringExpenses();
    expect(Object.fromEntries(list.map((row) => [row.name, row.status]))).toEqual({
      ดูแลเครื่องทำน้ำแข็ง: "upcoming", ค่าจ้างทำความสะอาด: "active", ค่าเช่า: "active", อินเทอร์เน็ต: "active", ค่าลิขสิทธิ์เพลง: "ended",
    });
    await expect(createRecurringExpense({ categoryId: cat(1), name: "ค่าเช่า", amount: "27000.00", firstMonth: "2027-01" })).resolves.toMatchObject({ status: "upcoming", activeFrom: "2027-01-01" });
    await expect(createRecurringExpense({ categoryId: cat(1), name: "x", amount: "1.00", firstMonth: "2026-11" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(endRecurringExpense(tpl(1))).resolves.toMatchObject({ status: "ended", activeUntil: "2026-12-31" });
    await expect(endRecurringExpense(tpl(1))).rejects.toMatchObject({ status: 400 });
    expect(await getRecurringExpenses({ categoryId: cat(7), active: "true" })).toHaveLength(2);
  });

  it("categories: add, system refused, delete with PIN ends its open templates today", async () => {
    await expect(createExpenseCategory("ค่าการตลาด")).resolves.toMatchObject({ sortOrder: 9, isActive: true });
    await expect(updateExpenseCategory(cat(6), { name: "x" })).rejects.toMatchObject({ code: "SYSTEM_CATEGORY" });
    await expect(deleteExpenseCategory(cat(5), "0000")).rejects.toMatchObject({ code: "PIN_INVALID" });
    await deleteExpenseCategory(cat(5), "1234");
    expect((await getExpenseCategories()).map((row) => row.name)).not.toContain("ค่าซ่อม");
    const repair = (await getExpenses({ month: "2026-11" })).find((row) => row.label === "ซ่อมเครื่องทำน้ำแข็ง");
    expect(repair).toMatchObject({ categoryName: "ค่าซ่อม", categoryDeleted: true });
    expect((await getRecurringExpenses()).map((row) => row.name)).not.toContain("ดูแลเครื่องทำน้ำแข็ง");
  });
});
