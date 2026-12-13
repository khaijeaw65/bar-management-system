import type { PermissionCode } from "@bar/contracts";

// The one page → permission map (BRIEF-056). The rail and the route guard both read it; first match wins.
// A rule lists the codes that open its page — any one of them is enough (BRIEF-102 P-5).
const RULES: ReadonlyArray<{ pattern: RegExp; needs: readonly PermissionCode[] }> = [
  { pattern: /^\/pos\/tables\/[^/]+\/order\/?$/, needs: ["orders:create"] },
  { pattern: /^\/pos\/tables\/?$/, needs: ["tables:read"] },
  { pattern: /^\/pos\/orders(\/|$)/, needs: ["orders:read"] },
  { pattern: /^\/pos\/payment(\/|$)/, needs: ["payments:read"] },
  { pattern: /^\/pos\/menu\/modifiers\/?$/, needs: ["menu:read"] },
  { pattern: /^\/pos\/menu\/[^/]+\/?$/, needs: ["menu:write"] },
  { pattern: /^\/pos\/menu\/?$/, needs: ["menu:read"] },
  // DR-048 A1: bar staff read the list and open containers; adding, editing and every deeper stock page stay manager-only.
  { pattern: /^\/pos\/stock\/?$/, needs: ["inventory:manage", "inventory:open_container"] },
  // BRIEF-107 P-1: before the deeper-stock rule (first match wins) — purchasing is its own permission.
  { pattern: /^\/pos\/stock\/purchasing(\/|$)/, needs: ["purchasing:manage"] },
  { pattern: /^\/pos\/stock\/.+/, needs: ["inventory:manage"] },
  // BRIEF-134 P-8: before the reports rule (first match wins) — expenses and P&L are finance:manage only.
  { pattern: /^\/pos\/reports\/pnl(\/|$)/, needs: ["finance:manage"] },
  // BRIEF-133 P-2: before the reports rule (first match wins) — the shift history and review are shift:manage only.
  { pattern: /^\/pos\/reports\/shifts(\/|$)/, needs: ["shift:manage"] },
  { pattern: /^\/pos\/reports(\/|$)/, needs: ["reports:read"] },
  // BRIEF-130 P-2: open and close the shift.
  { pattern: /^\/pos\/shift(\/|$)/, needs: ["shift:manage"] },
  // BRIEF-116 P-1: events first (first match wins); the bookings page opens for either code, so the rail link shows
  // for both — an event:manage-only holder is sent on to อีเวนต์ by the page.
  { pattern: /^\/pos\/reservations\/events(\/|$)/, needs: ["event:manage"] },
  // BRIEF-147 P-2: the door is its own permission, ahead of the bookings rule.
  { pattern: /^\/pos\/reservations\/door(\/|$)/, needs: ["ticket:check_in"] },
  { pattern: /^\/pos\/reservations\/?$/, needs: ["reservation:write", "event:manage"] },
  // Tables administration (BRIEF-069, CD-13)
  { pattern: /^\/pos\/settings\/tables(\/|$)/, needs: ["tables:manage"] },
  // BRIEF-112 P-1: the public venue page belongs to event:manage, before the general settings rule.
  { pattern: /^\/pos\/settings\/website(\/|$)/, needs: ["event:manage"] },
  // Before the general settings rule (first match wins): staff:manage alone reaches these (BRIEF-057, DR-029).
  { pattern: /^\/pos\/settings\/(staff|groups|policies)(\/|$)/, needs: ["staff:manage"] },
  // DR-029 (Field 2026-10-31): the settings page is back-office; พนักงาน holds venue:read but must not see it.
  { pattern: /^\/pos\/settings(\/|$)/, needs: ["venue:update"] },
];

export const POS_START_PAGES = [
  { href: "/pos/tables", label: "โต๊ะ" },
  { href: "/pos/orders", label: "ออเดอร์" },
  { href: "/pos/payment", label: "ชำระเงิน" },
  { href: "/pos/menu", label: "เมนู" },
  { href: "/pos/reports", label: "รายงาน" },
  { href: "/pos/settings", label: "ตั้งค่า" },
] as const;

export type PosStartPage = (typeof POS_START_PAGES)[number];

/** The codes a path's rule lists (any one opens it), or null for a path outside the map (no gate). */
export function permissionsForPath(pathname: string): readonly PermissionCode[] | null {
  return RULES.find((rule) => rule.pattern.test(pathname))?.needs ?? null;
}

/** P-5: the one answer to "may this person open this path" — no rule, or one of its codes held. */
export function canOpenPath(pathname: string, can: (code: PermissionCode) => boolean): boolean {
  const needs = permissionsForPath(pathname);
  return needs === null || needs.some(can);
}

/** The first top-level page the person can open, in rail order. */
export function firstAllowedPage(can: (code: PermissionCode) => boolean): PosStartPage | null {
  return POS_START_PAGES.find((page) => canOpenPath(page.href, can)) ?? null;
}
