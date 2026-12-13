import { describe, expect, it } from "vitest";
import { currentPage, PNL_PAGES, pnlHref } from "./sub-nav";

const [pnl, items, expenses] = PNL_PAGES;

describe("P&L sub-nav (BRIEF-135 P-1, P-8)", () => {
  it("the current page is the longest matching href; P&L matches only itself", () => {
    expect(currentPage("/pos/reports/pnl").label).toBe("P&L");
    expect(currentPage("/pos/reports/pnl/items").label).toBe("กำไรต่อเมนู");
    expect(currentPage("/pos/reports/pnl/expenses").label).toBe("ค่าใช้จ่าย");
    expect(currentPage("/pos/reports/pnl/recurring").label).toBe("ค่าใช้จ่ายประจำ");
    expect(currentPage("/pos/reports/pnl/categories").label).toBe("หมวด");
  });

  it("P&L and กำไรต่อเมนู keep the period, the expense pages keep the month", () => {
    const search = { month: "2026-12", period: "period=day&date=2026-12-09" };
    expect(pnlHref(items, search)).toBe("/pos/reports/pnl/items?period=day&date=2026-12-09");
    expect(pnlHref(pnl, search)).toBe("/pos/reports/pnl?period=day&date=2026-12-09");
    expect(pnlHref(expenses, search)).toBe("/pos/reports/pnl/expenses?month=2026-12");
  });

  it("a month alone (from the expense pages) opens that month; nothing chosen is a bare link", () => {
    expect(pnlHref(pnl, { month: "2026-11", period: null })).toBe("/pos/reports/pnl?month=2026-11");
    expect(pnlHref(expenses, { month: null, period: null })).toBe("/pos/reports/pnl/expenses");
    expect(pnlHref(items, { month: null, period: null })).toBe("/pos/reports/pnl/items");
  });
});
