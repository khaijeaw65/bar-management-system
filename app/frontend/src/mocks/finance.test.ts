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
  getPnl,
  getPnlItems,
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

// BRIEF-135 P-5 / P-6: the board's constants through the real client, so a drifting fixture fails its Zod parse.
describe("P&L mocks (BRIEF-135)", () => {
  it("พ.ย. 2569: the board's figures, the span before is ต.ค. 2569", async () => {
    const pnl = await getPnl({ period: "month", date: "2026-11-01" });
    expect([pnl.from, pnl.to, pnl.partial, pnl.previous.from, pnl.previous.to]).toEqual(["2026-11-01", "2026-11-30", false, "2026-10-01", "2026-10-31"]);
    expect(pnl.current).toMatchObject({ revenue: "412000.00", grossProfit: "267000.00", netProfit: "61500.00" });
    expect(pnl.current.otherIncome).toEqual({ total: "40000.00", lines: [] });
    expect(pnl.current.expenses.total).toBe("245500.00");
    expect(pnl.previous).toMatchObject({ revenue: "389500.00", netProfit: "56900.00" });
    expect(pnl.current.expenses.byCategory.map((row) => row.name)).toEqual([
      "ค่าแรง", "ค่าเช่า", "ค่านักดนตรี", "ค่าน้ำค่าไฟ", "อื่นๆ", "วัตถุดิบไม่นับสต็อก", "ค่าซ่อม",
    ]);
    expect(pnl.months).toBeUndefined();
  });

  it("the running month, today and the running year compare as far as today", async () => {
    const month = await getPnl({ period: "month", date: "2026-12-01" });
    expect([month.partial, month.previous.from, month.previous.to, month.current.netProfit]).toEqual([true, "2026-11-01", "2026-11-10", "51010.00"]);
    const today = await getPnl({ period: "day", date: "2026-12-10" });
    expect([today.partial, today.previous.from, today.current.grossProfit, today.current.netProfit]).toEqual([true, "2026-12-03", "6220.00", undefined]);
    const day = await getPnl({ period: "day", date: "2026-12-09" });
    expect([day.partial, day.current.grossProfit, day.previous.grossProfit]).toEqual([false, "9290.00", "8380.00"]);
    const year = await getPnl({ period: "year", date: "2026-01-01" });
    expect([year.partial, year.previous.from, year.previous.to]).toEqual([true, "2025-01-01", "2025-12-10"]);
    expect(year.months?.map((entry) => entry.netProfit)).toHaveLength(12);
    expect(year.months?.reduce((sum, entry) => sum + Number(entry.netProfit), 0)).toBe(585_510);
    expect(year.current.netProfit).toBe("585510.00");
  });

  it("any other period is all zero; the switches reach the screens", async () => {
    const other = await getPnl({ period: "month", date: "2026-10-01" });
    expect([other.current.revenue, other.current.expenses.total, other.current.otherIncome.total]).toEqual(["0.00", "0.00", "0.00"]);
    financeMockControls.control({ kind: "pnlMode", mode: "noRecipe" });
    expect((await getPnl({ period: "month", date: "2026-11-01" })).current.linesWithoutCost).toBe(1);
    financeMockControls.control({ kind: "pnlMode", mode: "empty" });
    expect((await getPnl({ period: "month", date: "2026-11-01" })).current.revenue).toBe("0.00");
    financeMockControls.control({ kind: "pnlMode", mode: "error" });
    await expect(getPnl({ period: "month", date: "2026-11-01" })).rejects.toBeInstanceOf(ApiError);
  });

  it("items: the 7 board rows in API order, scaled for other periods, no-recipe last", async () => {
    const rows = await getPnlItems({ period: "month", date: "2026-11-01" });
    expect(rows.map((row) => row.name)).toEqual([
      "Jameson Highball", "Jim Beam Highball", "Aperol Spritz", "Old Fashioned (Bulleit)", "Negroni", "ซิงห์ (ขวด)", "หมูยอทอด",
    ]);
    expect(rows[0]).toMatchObject({ quantity: 420, revenue: "92400.00", costPerUnit: "63.80", profit: "65604.00", marginPct: "71.0" });
    expect(rows[6]).toMatchObject({ revenue: "13500.00", cost: null, profit: null, marginPct: null, costPerUnit: null, hasRecipe: false });
    expect((await getPnlItems({ period: "day", date: "2026-12-10" }))[0]).toMatchObject({ quantity: 17, revenue: "3740.00" });
    expect((await getPnlItems({ period: "month", date: "2026-12-01" }))[0]?.quantity).toBe(139);
    expect((await getPnlItems({ period: "year", date: "2026-01-01" }))[0]).toMatchObject({ quantity: 4620, revenue: "1016400.00" });
    expect(await getPnlItems({ period: "month", date: "2026-10-01" })).toEqual([]);
    financeMockControls.control({ kind: "itemsMode", mode: "long" });
    expect((await getPnlItems({ period: "month", date: "2026-11-01" }))[5]?.name).toBe("ซิงห์ ขวดใหญ่ 620 ml (ขายเป็นขวด เสิร์ฟพร้อมน้ำแข็งและแก้ว)");
    financeMockControls.control({ kind: "itemsMode", mode: "empty" });
    expect(await getPnlItems({ period: "month", date: "2026-11-01" })).toEqual([]);
  });
});
