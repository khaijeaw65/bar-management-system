import { expect, test } from "vitest";
import { canOpenPath, firstAllowedPage, permissionsForPath } from "./pos-routes";

test("every POS page maps to the codes that open it", () => {
  expect(permissionsForPath("/pos/tables")).toEqual(["tables:read"]);
  expect(permissionsForPath("/pos/tables/abc/order")).toEqual(["orders:create"]);
  expect(permissionsForPath("/pos/orders")).toEqual(["orders:read"]);
  expect(permissionsForPath("/pos/payment")).toEqual(["payments:read"]);
  expect(permissionsForPath("/pos/menu")).toEqual(["menu:read"]);
  expect(permissionsForPath("/pos/menu/modifiers")).toEqual(["menu:read"]);
  expect(permissionsForPath("/pos/menu/new")).toEqual(["menu:write"]);
  expect(permissionsForPath("/pos/menu/7f2c")).toEqual(["menu:write"]);
  expect(permissionsForPath("/pos/stock")).toEqual(["inventory:manage", "inventory:open_container"]);
  expect(permissionsForPath("/pos/stock/new")).toEqual(["inventory:manage"]);
  expect(permissionsForPath("/pos/stock/7f2c")).toEqual(["inventory:manage"]);
  expect(permissionsForPath("/pos/stock/purchasing")).toEqual(["purchasing:manage"]);
  expect(permissionsForPath("/pos/stock/purchasing/orders/new")).toEqual(["purchasing:manage"]);
  expect(permissionsForPath("/pos/stock/purchasingx")).toEqual(["inventory:manage"]);
  expect(permissionsForPath("/pos/reports")).toEqual(["reports:read"]);
  expect(permissionsForPath("/pos/reports/pnl")).toEqual(["finance:manage"]);
  expect(permissionsForPath("/pos/reports/pnl/expenses")).toEqual(["finance:manage"]);
  expect(permissionsForPath("/pos/reports/pnlx")).toEqual(["reports:read"]);
  // BRIEF-133 P-2: the history and the summary are shift:manage, ahead of the reports rule.
  expect(permissionsForPath("/pos/reports/shifts")).toEqual(["shift:manage"]);
  expect(permissionsForPath("/pos/reports/shifts/5e000000-0000-4000-8000-000000000009")).toEqual(["shift:manage"]);
  expect(permissionsForPath("/pos/reports/shiftsx")).toEqual(["reports:read"]);
  expect(permissionsForPath("/pos/shift")).toEqual(["shift:manage"]);
  expect(permissionsForPath("/pos/shiftx")).toBeNull();
  expect(permissionsForPath("/pos/reservations/events")).toEqual(["event:manage"]);
  expect(permissionsForPath("/pos/reservations/events/7f2c/report")).toEqual(["event:manage"]);
  expect(permissionsForPath("/pos/reservations/door")).toEqual(["ticket:check_in"]);
  expect(permissionsForPath("/pos/reservations/events/7f2c/tickets")).toEqual(["event:manage"]);
  expect(permissionsForPath("/pos/reservations")).toEqual(["reservation:write", "event:manage"]);
  expect(permissionsForPath("/pos/settings")).toEqual(["venue:update"]);
  expect(permissionsForPath("/pos/settings/tables")).toEqual(["tables:manage"]);
  expect(permissionsForPath("/pos/settings/website")).toEqual(["event:manage"]);
  expect(permissionsForPath("/pos/settings/staff")).toEqual(["staff:manage"]);
  expect(permissionsForPath("/pos/settings/staff/7f2c")).toEqual(["staff:manage"]);
  expect(permissionsForPath("/pos/settings/groups")).toEqual(["staff:manage"]);
  expect(permissionsForPath("/pos/settings/policies")).toEqual(["staff:manage"]);
  expect(permissionsForPath("/login")).toBeNull();
});

test("the way back is the first page the person can open", () => {
  expect(firstAllowedPage(() => true)?.href).toBe("/pos/tables");
  expect(firstAllowedPage((code) => code === "orders:read")?.href).toBe("/pos/orders");
  expect(firstAllowedPage((code) => code === "reports:read")?.href).toBe("/pos/reports");
  expect(firstAllowedPage((code) => code === "venue:update")?.href).toBe("/pos/settings");
  expect(firstAllowedPage(() => false)).toBeNull();
});

test("P-5: /pos/stock opens with either stock code; deeper stock pages need inventory:manage", () => {
  const bar = (code: string) => code === "inventory:open_container";
  expect(canOpenPath("/pos/stock", bar)).toBe(true);
  expect(canOpenPath("/pos/stock/", bar)).toBe(true);
  expect(canOpenPath("/pos/stock/new", bar)).toBe(false);
  expect(canOpenPath("/pos/stock/7f2c/loss", bar)).toBe(false);
  expect(canOpenPath("/pos/stock/new", (code) => code === "inventory:manage")).toBe(true);
  expect(canOpenPath("/pos/stock/purchasing/receipts", (code) => code === "inventory:manage")).toBe(false);
  expect(canOpenPath("/pos/stock/purchasing/receipts", (code) => code === "purchasing:manage")).toBe(true);
  expect(canOpenPath("/login", () => false)).toBe(true);
});

test("BRIEF-116 P-1: the bookings page opens with either code; events need event:manage", () => {
  const staff = (code: string) => code === "reservation:write";
  const events = (code: string) => code === "event:manage";
  expect(canOpenPath("/pos/reservations", staff)).toBe(true);
  expect(canOpenPath("/pos/reservations", events)).toBe(true);
  expect(canOpenPath("/pos/reservations/events", staff)).toBe(false);
  expect(canOpenPath("/pos/reservations", () => false)).toBe(false);
});

test("BRIEF-130 P-2: the shift page needs shift:manage and is not a start page", () => {
  expect(canOpenPath("/pos/shift", (code) => code === "shift:manage")).toBe(true);
  expect(canOpenPath("/pos/shift", (code) => code !== "shift:manage")).toBe(false);
  expect(firstAllowedPage((code) => code === "shift:manage")).toBeNull();
});
