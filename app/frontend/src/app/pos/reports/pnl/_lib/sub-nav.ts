import type { Route } from "next";

// P-1: the one sub-nav list of the P&L page family. F⑤ (BRIEF-135) prepends P&L and กำไรต่อเมนู.
export const PNL_PAGES = [
  { href: "/pos/reports/pnl/expenses", label: "ค่าใช้จ่าย" },
  { href: "/pos/reports/pnl/recurring", label: "ค่าใช้จ่ายประจำ" },
  { href: "/pos/reports/pnl/categories", label: "หมวด" },
] as const satisfies ReadonlyArray<{ href: Route; label: string }>;

export type PnlPage = (typeof PNL_PAGES)[number];

/** A page's link, carrying the shared month (P-2) when one is chosen. */
export function pnlHref(page: PnlPage, month: string | null): Route {
  return (month ? `${page.href}?month=${month}` : page.href) as Route;
}
