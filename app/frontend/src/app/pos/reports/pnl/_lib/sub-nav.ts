import type { Route } from "next";

// P-1: the one sub-nav list of the P&L page family.
export const PNL_PAGES = [
  { href: "/pos/reports/pnl", label: "P&L" },
  { href: "/pos/reports/pnl/items", label: "กำไรต่อเมนู" },
  { href: "/pos/reports/pnl/expenses", label: "ค่าใช้จ่าย" },
  { href: "/pos/reports/pnl/recurring", label: "ค่าใช้จ่ายประจำ" },
  { href: "/pos/reports/pnl/categories", label: "หมวด" },
] as const satisfies ReadonlyArray<{ href: Route; label: string }>;

export type PnlPage = (typeof PNL_PAGES)[number];

/** The page a path belongs to: the longest matching `href` — "/pos/reports/pnl" is exact, or it would match them all. */
export function currentPage(pathname: string): PnlPage {
  const matches = PNL_PAGES.filter((page) => pathname === page.href || pathname.startsWith(`${page.href}/`));
  return matches.reduce((best, page) => (page.href.length > best.href.length ? page : best), PNL_PAGES[0]);
}

/** P&L and กำไรต่อเมนู share `?period&date`; the expense pages only share the month (P-8). */
export function isPeriodPage(page: PnlPage): boolean {
  return page.href === "/pos/reports/pnl" || page.href === "/pos/reports/pnl/items";
}

/** A page's link: P&L and กำไรต่อเมนู keep the period (else the month); the expense pages keep the shared month (P-2, P-8). */
export function pnlHref(page: PnlPage, search: { month: string | null; period: string | null }): Route {
  const month = search.month ? `month=${search.month}` : null;
  const query = isPeriodPage(page) ? (search.period ?? month) : month;
  return (query ? `${page.href}?${query}` : page.href) as Route;
}
