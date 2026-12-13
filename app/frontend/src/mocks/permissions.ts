import { PERMISSION_CODES, type PermissionCode } from "@bar/contracts";
import { http, HttpResponse } from "msw";

export type MockRole = "owner" | "manager" | "staff" | "menu_writer" | "no_toggle" | "no_finance" | "reports_reader";

const STAFF_CODES: readonly PermissionCode[] = [
  "menu:read",
  "menu:toggle_availability",
  "orders:read",
  "orders:create",
  "orders:update_status",
  "tables:read",
  "visits:read",
  "visits:open",
  "visits:close",
  "payments:read",
  "payments:create",
  "venue:read",
];

// The BRIEF-053 default policies, spelled out so a test reads what each role can do.
export const ROLE_CODES: Record<MockRole, readonly PermissionCode[]> = {
  owner: PERMISSION_CODES,
  // BRIEF-134 §4: no finance:manage (BRIEF-122 AC 2 — the owner's alone).
  manager: PERMISSION_CODES.filter((code) => code !== "staff:manage" && code !== "venue:update_payment" && code !== "finance:manage"),
  // BRIEF-102 P-11: the พนักงาน group opens containers (StockCore.ts); menu_writer keeps STAFF_CODES as before.
  // BRIEF-116 P-1: staff run bookings (design P4) — on this entry only, so menu_writer stays without it (AC 17).
  // BRIEF-147 P-10: and check tickets in at the door (the real Staff policy, TicketingCore.ts).
  staff: [...STAFF_CODES, "inventory:open_container", "reservation:write", "ticket:check_in"],
  // BRIEF-099 P-13: edits menus but holds no inventory:manage (ui.md S3 read-only recipe count).
  menu_writer: [...STAFF_CODES, "menu:write"],
  // BRIEF-114 P-10: staff without menu:toggle_availability (AC 4 no-button check).
  no_toggle: [...STAFF_CODES.filter((code) => code !== "menu:toggle_availability"), "inventory:open_container"],
  // BRIEF-134 §4: every code but finance:manage (AC 10).
  no_finance: PERMISSION_CODES.filter((code) => code !== "finance:manage"),
  // BRIEF-133 AC 4: reads reports but holds no shift:manage (no ประวัติกะ link, Forbidden on the history).
  reports_reader: [...STAFF_CODES, "reports:read"],
};

const ROLE_GROUP: Record<MockRole, string> = {
  owner: "เจ้าของ",
  manager: "ผู้จัดการ",
  staff: "พนักงาน",
  menu_writer: "ดูแลเมนู",
  no_toggle: "พนักงาน",
  no_finance: "ผู้จัดการ",
  reports_reader: "ดูรายงาน",
};

// Kept in sessionStorage so a Playwright test can pick a role and then open a page by URL (a reload restarts the worker).
const STORAGE_KEY = "pos-mock-role";

function currentRole(): MockRole {
  const stored = typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(STORAGE_KEY);
  const roles: readonly MockRole[] = ["manager", "staff", "menu_writer", "no_toggle", "no_finance", "reports_reader"];
  return roles.find((role) => role === stored) ?? "owner";
}

/** The mock enforces the same codes the permission endpoint reports, like the server does. */
export function mockRoleCan(code: PermissionCode): boolean {
  return ROLE_CODES[currentRole()].includes(code);
}

export function setMockRole(next: MockRole): void {
  if (typeof sessionStorage !== "undefined") sessionStorage.setItem(STORAGE_KEY, next);
}

export function resetMockRole(): void {
  if (typeof sessionStorage !== "undefined") sessionStorage.removeItem(STORAGE_KEY);
}

export const permissionHandlers = [
  http.get("*/api/me/permissions", () =>
    HttpResponse.json({
      status: 200,
      code: "",
      message: "success",
      data: {
        permissions: ROLE_CODES[currentRole()],
        groups: [{ id: "00000000-0000-4000-8000-0000000b0001", name: ROLE_GROUP[currentRole()], validUntil: null }],
      },
    }),
  ),
];

/** A one-off answer for tests that need a set no default role has (`server.use(onlyPermissions(...))`). */
export function onlyPermissions(...codes: PermissionCode[]) {
  return http.get("*/api/me/permissions", () =>
    HttpResponse.json({ status: 200, code: "", message: "success", data: { permissions: codes, groups: [] } }),
  );
}
