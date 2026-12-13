import { expect, test, type Locator, type Page } from "@playwright/test";

// BRIEF-130 AC 2–14 — POS shift open + close stepper on the MSW mocks (§6 fixture, P-5 controls).
// Clock: 2026-12-10 02:04 Bangkok. Shift opened 2026-12-09 18:00 (business date 9 ธ.ค.) by Beam.
test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });

type ShiftKind =
  | "state-none"
  | "state-open"
  | "delay"
  | "error"
  | "openConflict"
  | "openError"
  | "tickError"
  | "tickNoShift"
  | "noManual"
  | "inventoryError"
  | "sendError"
  | "sendNoShift"
  | "noLowStock"
  | "closeError"
  | "closeNoShift"
  | "longText"
  | "noTabs";

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
}

type Role = "owner" | "manager" | "staff" | "menu_writer";

const NOW = new Date("2026-12-09T19:04:00Z");
const PROOF = "../../.field-kit/proof";
const SHIFT_STORAGE = "pos-mock-shift";
const VENUE_STORAGE = "pos-mock-venue";

// §6 fixture ids (mocks/shift.ts serves the same ones).
const PAY = { T3: "5b000000-0000-4000-8000-000000000003", T9: "5b000000-0000-4000-8000-000000000009" };
const ITEM = {
  jimBeam: "5c000000-0000-4000-8000-000000000001",
  bulleit: "5c000000-0000-4000-8000-000000000002",
  aperol: "5c000000-0000-4000-8000-000000000003",
};
const LONG_WHO = "ณัฐวัฒน์ จิรกุลประดิษฐ์";
const LONG_ITEM = "Johnnie Walker Blue Label Limited Edition 700 ml";

async function asRole(page: Page, role: Role) {
  await page.addInitScript((value) => sessionStorage.setItem("pos-mock-role", value), role);
}

/** P-5: controls and the venue flag, set before the first page load (the mocks read sessionStorage per request). */
async function preset(page: Page, kinds: ShiftKind[], venue: { shiftCloseEnabled: boolean } | null = null) {
  await page.addInitScript(
    ([key, value]) => sessionStorage.setItem(key, value),
    [SHIFT_STORAGE, JSON.stringify(kinds.map((kind) => ({ kind })))] as const,
  );
  if (venue === null) return;
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key, value), [VENUE_STORAGE, JSON.stringify(venue)] as const);
}

async function visit(page: Page, path: string) {
  await page.clock.setFixedTime(NOW);
  await page.goto(path);
}

async function writes(page: Page, method: string, path: RegExp): Promise<WriteEntry[]> {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { shift?: unknown } }).__posMock?.shift))
    .toBe("object");
  const all = await page.evaluate(() =>
    (window as unknown as { __posMock: { shift: { writes: () => WriteEntry[] } } }).__posMock.shift.writes(),
  );
  return all.filter((entry) => entry.method === method && path.test(new URL(entry.url).pathname));
}

const opens = (page: Page) => writes(page, "POST", /\/api\/shifts$/);
const checks = (page: Page, method: "POST" | "DELETE", paymentId: string) =>
  writes(page, method, new RegExp(`/api/shifts/current/payments/${paymentId}/check$`));
const sends = (page: Page) => writes(page, "POST", /\/api\/shifts\/current\/restock-checklist$/);
const closes = (page: Page) => writes(page, "POST", /\/api\/shifts\/current\/close$/);

/** Counts GET requests to a path from now on. */
function countGets(page: Page, path: RegExp): { count: () => number } {
  let seen = 0;
  page.on("request", (request) => {
    if (request.method() === "GET" && path.test(new URL(request.url()).pathname)) seen += 1;
  });
  return { count: () => seen };
}

const rail = (page: Page) => page.getByRole("navigation", { name: "เมนูหลัก" });
const shiftLink = (page: Page) => rail(page).getByRole("link", { name: "กะ", exact: true });
const toast = (page: Page, title: string) => page.getByRole("alertdialog", { name: title, exact: true });
const steps = (page: Page) => page.getByRole("navigation", { name: "ขั้นตอนปิดกะ" });
const stepButton = (page: Page, n: number) => steps(page).getByRole("button", { name: new RegExp(`^ขั้น ${n} · `) });
const stepTitle = (page: Page, title: string) => page.getByRole("heading", { level: 2, name: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) });
const footerButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const openDialog = (page: Page) => page.getByRole("dialog", { name: "เปิดกะ" });
const closeDialog = (page: Page) => page.getByRole("dialog", { name: "ปิดกะ" });
const manualList = (page: Page) => page.getByRole("list", { name: "โอนที่ยืนยันเอง" });
const manualRow = (page: Page, table: string) =>
  manualList(page).getByRole("listitem").filter({ has: page.getByText(table, { exact: true }) });
const stockList = (page: Page) => page.getByRole("list", { name: "ของใกล้หมด" });
const stockRow = (page: Page, name: string) =>
  stockList(page).getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
const checkbox = (scope: Locator | Page, name: string) => scope.getByRole("checkbox", { name, exact: true });
/** HeroUI keeps the input hidden; the visible part is its label (as purchasing-reorder.spec.ts). */
const tick = (page: Page, name: string) =>
  page.locator("label").filter({ has: page.getByRole("checkbox", { name, exact: true }) }).click();
const searchBox = (page: Page) => page.getByRole("searchbox", { name: "เพิ่มรายการ (ค้นหาชื่อสต็อก)" });
const noShiftHeading = (page: Page) => page.getByRole("heading", { level: 1, name: "ยังไม่มีกะที่เปิดอยู่" });

/** A sheet sits on the bottom edge of the 844 px viewport. */
async function bottomOf(locator: Locator): Promise<number> {
  return Math.round(await locator.evaluate((element) => element.getBoundingClientRect().bottom));
}

function sortedItemIds(entry: WriteEntry | undefined): string[] {
  const ids = entry?.body?.itemIds;
  if (!Array.isArray(ids)) throw new Error("the send has no itemIds array");
  return ids.map(String).sort();
}

async function horizontalOverflow(page: Page): Promise<boolean> {
  return await page.locator("main").evaluate((main) => main.scrollWidth > main.clientWidth);
}

/** The stepper loaded at ①, asserted so a missing screen fails here. */
async function openStepper(page: Page, kinds: ShiftKind[] = [], role: Role = "manager") {
  await asRole(page, role);
  await preset(page, ["state-open", ...kinds]);
  await visit(page, "/pos/shift");
  await expect(page.getByRole("heading", { level: 1, name: "ปิดกะ · กะ 18:00" })).toBeVisible();
}

async function openNoShift(page: Page, kinds: ShiftKind[] = []) {
  await asRole(page, "manager");
  await preset(page, ["state-none", ...kinds]);
  await visit(page, "/pos/shift");
  await expect(noShiftHeading(page)).toBeVisible();
}

async function goToStep(page: Page, n: number) {
  await stepButton(page, n).click();
  await expect(stepButton(page, n)).toHaveAttribute("aria-current", "step");
}

test.describe("AC 2 — rail item and permission", () => {
  test("owner with the flag on: กะ right after สต็อก and before แขก, opens /pos/shift", async ({ page }) => {
    await preset(page, ["state-none"], { shiftCloseEnabled: true });
    await visit(page, "/pos/tables");
    await expect(shiftLink(page)).toBeVisible();
    await expect(shiftLink(page)).toHaveAttribute("href", "/pos/shift");
    const labels = (await rail(page).locator(":scope > *").allInnerTexts()).map((text) => text.trim());
    const at = labels.indexOf("กะ");
    expect(labels[at - 1]).toBe("สต็อก");
    expect(labels[at + 1]).toBe("แขก");
    await shiftLink(page).click();
    await expect(page).toHaveURL(/\/pos\/shift$/);
    await expect(noShiftHeading(page)).toBeVisible();
  });

  test("manager with the flag on sees the link", async ({ page }) => {
    await asRole(page, "manager");
    await preset(page, ["state-none"], { shiftCloseEnabled: true });
    await visit(page, "/pos/tables");
    await expect(shiftLink(page)).toBeVisible();
  });

  test("flag off: no link", async ({ page }) => {
    await preset(page, ["state-none"], { shiftCloseEnabled: false });
    const venueGets = countGets(page, /\/api\/venue$/);
    await visit(page, "/pos/menu");
    await expect(rail(page).getByRole("link", { name: "เมนู", exact: true })).toBeVisible();
    await expect.poll(venueGets.count).toBeGreaterThan(0);
    await expect(shiftLink(page)).toHaveCount(0);
  });

  test("staff with the flag on: no link", async ({ page }) => {
    await asRole(page, "staff");
    await preset(page, ["state-none"], { shiftCloseEnabled: true });
    await visit(page, "/pos/menu");
    await expect(rail(page).getByRole("link", { name: "เมนู", exact: true })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: "สิงห์" })).toBeVisible();
    await expect(shiftLink(page)).toHaveCount(0);
  });

  // Staff already read GET /venue for the booking warnings (useTodayBookings), so the rail's own gate is shown with a
  // holder that has neither shift:manage nor any other venue reader.
  test("no shift:manage: the rail sends no GET /venue", async ({ page }) => {
    await asRole(page, "menu_writer");
    await preset(page, ["state-none"], { shiftCloseEnabled: true });
    const venueGets = countGets(page, /\/api\/venue$/);
    await visit(page, "/pos/menu");
    await expect(rail(page).getByRole("link", { name: "เมนู", exact: true })).toBeVisible();
    await expect(page.getByRole("rowheader", { name: "สิงห์" })).toBeVisible();
    await expect(shiftLink(page)).toHaveCount(0);
    expect(venueGets.count()).toBe(0);
  });

  test("staff opening /pos/shift gets the shared Forbidden screen and no shift request", async ({ page }) => {
    await asRole(page, "staff");
    await preset(page, ["state-open"], { shiftCloseEnabled: true });
    const shiftGets = countGets(page, /\/api\/shifts/);
    await visit(page, "/pos/shift");
    await expect(page.getByText("บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้")).toBeVisible();
    expect(shiftGets.count()).toBe(0);
  });
});

test.describe("AC 3–5 — open", () => {
  test("AC 3: no open shift shows the no-shift state with เปิดกะ, no history line or link", async ({ page }) => {
    await openNoShift(page);
    await expect(page.getByRole("button", { name: "เปิดกะ", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "ดูประวัติกะ" })).toHaveCount(0);
    await expect(page.getByText(/กะล่าสุด/)).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC3-shift-open-none-1280.png` });
  });

  test("AC 4: dialog lines, trimmed note, one POST on a double click, then the stepper at ①", async ({ page }) => {
    await openNoShift(page);
    await page.getByRole("button", { name: "เปิดกะ", exact: true }).click();
    const dialog = openDialog(page);
    await expect(dialog.getByRole("heading", { name: "เปิดกะ?" })).toBeVisible();
    await expect(dialog.getByText("วันทำการ 9 ธ.ค. 2569 (ตัดรอบ 06:00)")).toBeVisible();
    await expect(dialog.getByText("เวลาเปิด 02:04 · เปิดโดย Beam")).toBeVisible();
    const note = dialog.getByRole("textbox", { name: "หมายเหตุ (ไม่บังคับ)" });
    await expect(note).toHaveAttribute("placeholder", "เช่น กะวันศุกร์ งานเลี้ยงรอบ 21:00");
    await page.screenshot({ path: `${PROOF}/AC4-shift-open-dialog-1280.png` });
    await note.fill("  run note  ");
    await dialog.getByRole("button", { name: "เปิดกะ", exact: true }).dblclick();
    await expect(page.getByRole("heading", { level: 1, name: "ปิดกะ · กะ 02:04" })).toBeVisible();
    await expect(stepButton(page, 1)).toHaveAttribute("aria-current", "step");
    const posted = await opens(page);
    expect(posted).toHaveLength(1);
    expect(posted[0]?.body).toEqual({ note: "run note" });
  });

  test("AC 4: the open button is pending while the request runs", async ({ page }) => {
    await openNoShift(page, ["delay"]);
    await page.getByRole("button", { name: "เปิดกะ", exact: true }).click();
    const confirm = openDialog(page).getByRole("button", { name: "เปิดกะ", exact: true });
    await confirm.click();
    await expect(confirm).toBeDisabled();
    await page.screenshot({ path: `${PROOF}/AC4-shift-open-pending-1280.png` });
    await expect(page.getByRole("heading", { level: 1, name: "ปิดกะ · กะ 02:04" })).toBeVisible();
  });

  test("AC 4: an empty note sends no note", async ({ page }) => {
    await openNoShift(page);
    await page.getByRole("button", { name: "เปิดกะ", exact: true }).click();
    await openDialog(page).getByRole("button", { name: "เปิดกะ", exact: true }).click();
    await expect(stepButton(page, 1)).toBeVisible();
    const posted = await opens(page);
    expect(posted).toHaveLength(1);
    expect(posted[0]?.body).toEqual({});
  });

  test("AC 4: open fails → danger Toast, the dialog stays with the note", async ({ page }) => {
    await openNoShift(page, ["openError"]);
    await page.getByRole("button", { name: "เปิดกะ", exact: true }).click();
    const dialog = openDialog(page);
    await dialog.getByRole("textbox", { name: "หมายเหตุ (ไม่บังคับ)" }).fill("คืนวันศุกร์");
    await dialog.getByRole("button", { name: "เปิดกะ", exact: true }).click();
    await expect(toast(page, "เปิดกะไม่สำเร็จ ลองอีกครั้ง")).toBeVisible();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("textbox", { name: "หมายเหตุ (ไม่บังคับ)" })).toHaveValue("คืนวันศุกร์");
  });

  test("AC 5: SHIFT_ALREADY_OPEN shows who and how long, and leads to the open shift", async ({ page }) => {
    await openNoShift(page, ["openConflict"]);
    await page.getByRole("button", { name: "เปิดกะ", exact: true }).click();
    await openDialog(page).getByRole("button", { name: "เปิดกะ", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "มีกะเปิดอยู่แล้ว" })).toBeVisible();
    await expect(page.getByText("กะ 18:00 เปิดโดย ต้น · เปิดอยู่ 8 ชม. 4 นาที")).toBeVisible();
    await expect(page.getByText("มีกะเปิดได้ครั้งละหนึ่งกะ")).toBeVisible();
    await expect(openDialog(page)).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC5-shift-open-conflict-1280.png` });
    const currentGets = countGets(page, /\/api\/shifts\/current$/);
    await page.getByRole("button", { name: "ไปที่กะที่เปิดอยู่" }).click();
    await expect(steps(page)).toBeVisible();
    expect(currentGets.count()).toBeGreaterThan(0);
  });
});

test.describe("AC 6–7 — stepper load and ①", () => {
  test("AC 6: skeleton while loading", async ({ page }) => {
    await asRole(page, "manager");
    await preset(page, ["state-open", "delay"]);
    await visit(page, "/pos/shift");
    await expect(page.locator('main [aria-busy="true"]').first()).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC6-shift-close-loading-1280.png` });
    await expect(page.getByRole("heading", { level: 1, name: "ปิดกะ · กะ 18:00" })).toBeVisible();
  });

  test("AC 6: load error shows a danger Alert, retry refetches", async ({ page }) => {
    await asRole(page, "manager");
    await preset(page, ["state-open", "error"]);
    await visit(page, "/pos/shift");
    await expect(page.getByText("โหลดข้อมูลกะไม่สำเร็จ")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC6-shift-close-error-1280.png` });
    const currentGets = countGets(page, /\/api\/shifts\/current$/);
    await page.getByRole("button", { name: "ลองอีกครั้ง", exact: true }).click();
    await expect.poll(currentGets.count).toBeGreaterThan(0);
  });

  test("AC 7: ① head, window, money, open tabs and footer", async ({ page }) => {
    await openStepper(page);
    const main = page.locator("main");
    await expect(main.getByText("กะ 18:00 · 9 ธ.ค. · เปิดโดย Beam", { exact: true })).toBeVisible();
    await expect(main.getByText("เปิดอยู่ 8 ชม. 4 นาที", { exact: true })).toBeVisible();
    await expect(stepTitle(page, "① ยอดเงินกะนี้")).toBeVisible();
    await expect(main.getByText("18:00 → ตอนนี้ 02:04", { exact: true }).first()).toBeVisible();
    for (const label of ["โอน (ตรวจสลิปแล้ว)", "โอน (ยืนยันเอง)", "เงินสด (ยอดรวมเท่านั้น)", "รวมทั้งกะ"]) {
      await expect(main.getByText(label, { exact: true })).toBeVisible();
    }
    for (const value of ["฿18,400.00", "฿1,200.00", "฿600.00", "฿20,200.00"]) {
      await expect(main.getByText(value, { exact: true })).toBeVisible();
    }
    await expect(main.getByText("2 รายการ · ยังไม่ตรวจ 2", { exact: true })).toBeVisible();
    await expect(main.getByText("ยังมีบิลค้าง 2 โต๊ะ")).toBeVisible();
    await expect(main.getByText(/ปิดกะได้ — บิลยกไปกะถัดไป/)).toBeVisible();
    const tabs = page.getByRole("list", { name: "บิลค้าง" });
    await expect(tabs.getByRole("listitem")).toHaveCount(2);
    await expect(tabs.getByRole("listitem").nth(0)).toContainText("T4");
    await expect(tabs.getByRole("listitem").nth(0)).toContainText("เปิด 22:10");
    await expect(tabs.getByRole("listitem").nth(1)).toContainText("T7");
    await expect(tabs.getByRole("listitem").nth(1)).toContainText("เปิด 23:05");
    await expect(main.getByText("ขั้น 1 / 4 · บิลค้างไม่ขวางการปิด")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC7-shift-close-step1-1280.png` });
  });

  test("AC 7: no open tabs shows the all-closed line", async ({ page }) => {
    await openStepper(page, ["noTabs"]);
    await expect(page.getByText("ไม่มีบิลค้าง — ทุกโต๊ะปิดแล้ว")).toBeVisible();
  });
});

test.describe("AC 8 — ② hand-confirmed transfers", () => {
  test("tick T3 → ตรวจแล้ว by Beam, untick → ยังไม่ตรวจ", async ({ page }) => {
    await openStepper(page);
    await footerButton(page, "ถัดไป").click();
    await expect(stepTitle(page, "② ตรวจโอนที่ยืนยันเอง")).toBeVisible();
    const t3 = manualRow(page, "T3");
    await expect(t3).toContainText("฿600.00");
    await expect(t3).toContainText("ยืนยันโดย ต้น 23:40 · เหตุผล: สลิปอ่านไม่ได้");
    await expect(t3.getByText("ยังไม่ตรวจ", { exact: true })).toBeVisible();
    await expect(manualRow(page, "T9")).toContainText("ยืนยันโดย แนน 00:12 · เหตุผล: ระบบตรวจสลิปล่มชั่วคราว");

    await tick(page, "ตรวจแล้ว T3 ฿600.00");
    await expect(t3.getByText("ตรวจแล้ว", { exact: true })).toBeVisible();
    await expect(t3.getByText("Beam 02:04")).toBeVisible();
    await expect(checkbox(page, "ตรวจแล้ว T3 ฿600.00")).toBeChecked();
    const ticked = await checks(page, "POST", PAY.T3);
    expect(ticked).toHaveLength(1);
    expect(ticked[0]?.body).toEqual({});
    await page.screenshot({ path: `${PROOF}/AC8-shift-close-step2-ticked-1280.png` });

    await tick(page, "ตรวจแล้ว T3 ฿600.00");
    await expect(t3.getByText("ยังไม่ตรวจ", { exact: true })).toBeVisible();
    await expect(checkbox(page, "ตรวจแล้ว T3 ฿600.00")).not.toBeChecked();
    expect(await checks(page, "DELETE", PAY.T3)).toHaveLength(1);
  });

  test("a failed tick reverts the row with a danger Toast", async ({ page }) => {
    await openStepper(page, ["tickError"]);
    await goToStep(page, 2);
    await tick(page, "ตรวจแล้ว T3 ฿600.00");
    await expect(toast(page, "ติ๊กไม่สำเร็จ")).toBeVisible();
    await expect(toast(page, "ติ๊กไม่สำเร็จ")).toContainText("T3 ยังไม่ถูกบันทึก — ลองอีกครั้ง");
    await expect(checkbox(page, "ตรวจแล้ว T3 ฿600.00")).not.toBeChecked();
    await expect(manualRow(page, "T3").getByText("ยังไม่ตรวจ", { exact: true })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC8-shift-close-tick-failed-1280.png` });
  });

  test("a tick answered NO_OPEN_SHIFT shows the closed-elsewhere state", async ({ page }) => {
    await openStepper(page, ["tickNoShift"]);
    await goToStep(page, 2);
    await tick(page, "ตรวจแล้ว T3 ฿600.00");
    await expect(page.getByText("กะนี้ถูกปิดแล้วจากอีกเครื่อง")).toBeVisible();
    await expect(page.getByText(/ยอดด้านล่างเป็นยอดก่อนปิด/)).toBeVisible();
    await expect(checkbox(page, "ตรวจแล้ว T9 ฿600.00")).toBeDisabled();
  });

  test("no hand-confirmed transfers: ไม่มีรายการ and the step is done", async ({ page }) => {
    await openStepper(page, ["noManual"]);
    await expect(stepButton(page, 2)).toHaveAccessibleName("ขั้น 2 · ตรวจโอนที่ยืนยันเอง · ไม่มีรายการ");
    await goToStep(page, 2);
    await expect(page.getByText("ไม่มีโอนที่ยืนยันเองในกะนี้ — ไม่ต้องตรวจ")).toBeVisible();
    await goToStep(page, 3);
    await expect(stepButton(page, 2)).toHaveAttribute("data-state", "done");
    await expect(stepButton(page, 2)).toHaveAccessibleName("ขั้น 2 · ตรวจโอนที่ยืนยันเอง · ไม่มีรายการ");
  });
});

test.describe("AC 9 — ③ low stock", () => {
  test("rows, all unticked; tick 2 and send → one POST, Toast and sent marks", async ({ page }) => {
    await openStepper(page);
    await goToStep(page, 3);
    await expect(stepTitle(page, "③ ของใกล้หมด")).toBeVisible();
    await expect(stockList(page).getByRole("listitem")).toHaveCount(2);
    await expect(stockRow(page, "Jim Beam")).toContainText("เหลือ 0 ขวด");
    await expect(stockRow(page, "Jim Beam").getByText("หมด", { exact: true })).toBeVisible();
    await expect(stockRow(page, "Bulleit Bourbon")).toContainText("เหลือ 1 ขวด + 100 ml");
    await expect(stockRow(page, "Bulleit Bourbon").getByText("ใกล้หมด", { exact: true })).toBeVisible();
    await expect(stockList(page).getByText("Aperol", { exact: true })).toHaveCount(0);
    await expect(stockList(page).getByText("มะนาว", { exact: true })).toHaveCount(0);
    await expect(checkbox(page, "ต้องสั่ง Jim Beam")).not.toBeChecked();
    await expect(checkbox(page, "ต้องสั่ง Bulleit Bourbon")).not.toBeChecked();

    await tick(page, "ต้องสั่ง Jim Beam");
    await tick(page, "ต้องสั่ง Bulleit Bourbon");
    await page.getByRole("button", { name: "ส่งเข้ารายการต้องสั่ง (2)", exact: true }).dblclick();
    await expect(toast(page, "ส่ง 2 รายการไปหน้า ต้องสั่งแล้ว")).toBeVisible();
    const sent = await sends(page);
    expect(sent).toHaveLength(1);
    expect(sortedItemIds(sent[0])).toEqual([ITEM.jimBeam, ITEM.bulleit].sort());
    await expect(stockRow(page, "Jim Beam").getByText("ส่งแล้ว", { exact: true })).toBeVisible();
    await expect(stockRow(page, "Bulleit Bourbon").getByText("ส่งแล้ว", { exact: true })).toBeVisible();
    await expect(page.getByText("ส่งแล้ว 2 รายการ — ไปอยู่ในหน้า ต้องสั่ง (จัดซื้อ)")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC9-shift-close-step3-sent-1280.png` });
  });

  test("search adds any listed item ticked; a second send sends only the new tick", async ({ page }) => {
    await openStepper(page);
    await goToStep(page, 3);
    await tick(page, "ต้องสั่ง Jim Beam");
    await page.getByRole("button", { name: "ส่งเข้ารายการต้องสั่ง (1)", exact: true }).click();
    await expect(toast(page, "ส่ง 1 รายการไปหน้า ต้องสั่งแล้ว")).toBeVisible();

    await searchBox(page).fill("aper");
    await page.getByRole("button", { name: "เพิ่ม Aperol", exact: true }).click();
    await expect(stockRow(page, "Aperol")).toBeVisible();
    await expect(checkbox(page, "ต้องสั่ง Aperol")).toBeChecked();
    await page.getByRole("button", { name: "ส่งเข้ารายการต้องสั่ง (1)", exact: true }).click();
    await expect(toast(page, "ส่ง 1 รายการไปหน้า ต้องสั่งแล้ว").last()).toBeVisible();
    await expect.poll(async () => (await sends(page)).length).toBe(2);
    const second = (await sends(page))[1];
    expect(second?.body).toEqual({ itemIds: [ITEM.aperol] });
  });

  test("an inventory load error stays in the ③ card; the rest of the page works", async ({ page }) => {
    await openStepper(page, ["inventoryError"]);
    await goToStep(page, 3);
    await expect(page.getByText("โหลดรายการสต็อกไม่สำเร็จ")).toBeVisible();
    await expect(page.getByRole("button", { name: "ลองอีกครั้ง", exact: true })).toBeVisible();
    await footerButton(page, "ถัดไป").click();
    await expect(stepTitle(page, "④ สรุป + ปิดกะ")).toBeVisible();
  });

  test("a failed send keeps the ticks with a danger Toast", async ({ page }) => {
    await openStepper(page, ["sendError"]);
    await goToStep(page, 3);
    await tick(page, "ต้องสั่ง Jim Beam");
    await tick(page, "ต้องสั่ง Bulleit Bourbon");
    await page.getByRole("button", { name: "ส่งเข้ารายการต้องสั่ง (2)", exact: true }).click();
    await expect(toast(page, "ส่งไม่สำเร็จ ลองอีกครั้ง")).toBeVisible();
    await expect(checkbox(page, "ต้องสั่ง Jim Beam")).toBeChecked();
    await expect(checkbox(page, "ต้องสั่ง Bulleit Bourbon")).toBeChecked();
  });

  test("a send answered NO_OPEN_SHIFT shows the closed-elsewhere state", async ({ page }) => {
    await openStepper(page, ["sendNoShift"]);
    await goToStep(page, 3);
    await tick(page, "ต้องสั่ง Jim Beam");
    await page.getByRole("button", { name: "ส่งเข้ารายการต้องสั่ง (1)", exact: true }).click();
    await expect(page.getByText("กะนี้ถูกปิดแล้วจากอีกเครื่อง")).toBeVisible();
  });

  test("no low stock: the empty line and the step is done", async ({ page }) => {
    await openStepper(page, ["noLowStock"]);
    await goToStep(page, 3);
    await expect(page.getByText("ไม่มีของถึงเกณฑ์เตือน — เพิ่มรายการเองได้ด้านล่าง")).toBeVisible();
    await goToStep(page, 4);
    await expect(stepButton(page, 3)).toHaveAttribute("data-state", "done");
    await expect(stepButton(page, 3)).toHaveAccessibleName("ขั้น 3 · ของใกล้หมด · ไม่มีของถึงเกณฑ์");
  });
});

test.describe("AC 10–11 — step rail and ④", () => {
  test("AC 10: rail states, labels, footer buttons and tap-back", async ({ page }) => {
    await openStepper(page);
    await expect(stepButton(page, 1)).toHaveAttribute("data-state", "current");
    await expect(stepButton(page, 2)).toHaveAccessibleName("ขั้น 2 · ตรวจโอนที่ยืนยันเอง · 2 รายการรอตรวจ");
    await expect(stepButton(page, 2)).toHaveAttribute("data-state", "todo");
    await expect(stepButton(page, 3)).toHaveAccessibleName("ขั้น 3 · ของใกล้หมด · 2 รายการถึงเกณฑ์");
    await expect(stepButton(page, 4)).toHaveAccessibleName("ขั้น 4 · สรุป + ปิดกะ · ตรวจยอดแล้วปิด");
    await expect(footerButton(page, "ย้อนกลับ")).toHaveCount(0);
    await expect(footerButton(page, "ปิดกะ")).toHaveCount(0);

    await footerButton(page, "ถัดไป").click();
    await expect(stepButton(page, 2)).toHaveAttribute("aria-current", "step");
    await expect(stepButton(page, 1)).toHaveAttribute("data-state", "done");
    await expect(stepButton(page, 1)).toHaveAccessibleName("ขั้น 1 · ยอดเงินกะนี้ · รวม ฿20,200.00 · บิลค้าง 2 โต๊ะ ยกไปกะถัดไป");
    await expect(page.getByText("ขั้น 2 / 4 · ไม่ติ๊กก็ไปต่อได้ — ขึ้น ยังไม่ตรวจ ในสรุปเจ้าของ")).toBeVisible();

    await footerButton(page, "ย้อนกลับ").click();
    await expect(stepButton(page, 1)).toHaveAttribute("aria-current", "step");

    await goToStep(page, 3);
    await tick(page, "ต้องสั่ง Jim Beam");
    await tick(page, "ต้องสั่ง Bulleit Bourbon");
    await goToStep(page, 4);
    await expect(stepButton(page, 2)).toHaveAttribute("data-state", "warn");
    await expect(stepButton(page, 2)).toHaveAccessibleName("ขั้น 2 · ตรวจโอนที่ยืนยันเอง · ยังไม่ตรวจ 2 รายการ");
    await expect(stepButton(page, 3)).toHaveAttribute("data-state", "warn");
    await expect(stepButton(page, 3)).toHaveAccessibleName("ขั้น 3 · ของใกล้หมด · ติ๊ก 2 · ยังไม่ส่ง");
    await expect(footerButton(page, "ถัดไป")).toHaveCount(0);
    await expect(footerButton(page, "ปิดกะ")).toBeVisible();
    await expect(page.getByText("ขั้น 4 / 4 · ปิดแล้วสรุปแก้ไม่ได้")).toBeVisible();
  });

  test("AC 11: ④ with 1 unticked, 2 ticked-not-sent and 2 open tabs", async ({ page }) => {
    await openStepper(page);
    await goToStep(page, 2);
    await tick(page, "ตรวจแล้ว T3 ฿600.00");
    await expect(manualRow(page, "T3").getByText("ตรวจแล้ว", { exact: true })).toBeVisible();
    await goToStep(page, 3);
    await tick(page, "ต้องสั่ง Jim Beam");
    await tick(page, "ต้องสั่ง Bulleit Bourbon");
    await goToStep(page, 4);
    await expect(page.getByText("ยังค้างอยู่ (ไม่ขวางการปิด)")).toBeVisible();
    await expect(page.getByText("ยังไม่ตรวจ 1 รายการ (T9 ฿600.00) — ขึ้นในสรุปของเจ้าของ")).toBeVisible();
    await expect(page.getByText("ติ๊กของ 2 รายการแต่ยังไม่ส่งเข้ารายการต้องสั่ง")).toBeVisible();
    await expect(page.getByText("บิลค้าง 2 โต๊ะ ยกไปกะถัดไป", { exact: true })).toBeVisible();
    await expect(page.getByText("บิลค้างยกไป", { exact: true })).toBeVisible();
    await expect(page.getByText("เช็กเอาท์พนักงาน")).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC11-shift-close-step4-1280.png` });
  });

  test("AC 11: skipped ② ③ — both warnings", async ({ page }) => {
    await openStepper(page);
    await goToStep(page, 4);
    await expect(page.getByText("ยังไม่ตรวจ 2 รายการ (T3 ฿600.00, T9 ฿600.00) — ขึ้นในสรุปของเจ้าของ")).toBeVisible();
    await expect(page.getByText("ของใกล้หมด 2 รายการยังไม่ได้ส่ง")).toBeVisible();
    await expect(stepButton(page, 3)).toHaveAccessibleName("ขั้น 3 · ของใกล้หมด · ยังไม่ได้ส่ง 2 รายการ");
    await page.screenshot({ path: `${PROOF}/AC11-shift-close-step4-skipped-1280.png` });
  });

  test("AC 11: nothing open — all clear", async ({ page }) => {
    await openStepper(page, ["noManual", "noLowStock", "noTabs"]);
    await goToStep(page, 4);
    await expect(page.getByText("ทุกขั้นตรวจครบ — ปิดกะได้")).toBeVisible();
    for (const n of [1, 2, 3]) await expect(stepButton(page, n)).toHaveAttribute("data-state", "done");
    await page.screenshot({ path: `${PROOF}/AC11-shift-close-step4-clean-1280.png` });
  });
});

test.describe("AC 12–13 — close", () => {
  async function readyToClose(page: Page, kinds: ShiftKind[] = []) {
    await openStepper(page, kinds);
    await goToStep(page, 2);
    await tick(page, "ตรวจแล้ว T3 ฿600.00");
    await expect(manualRow(page, "T3").getByText("ตรวจแล้ว", { exact: true })).toBeVisible();
    await goToStep(page, 3);
    await tick(page, "ต้องสั่ง Jim Beam");
    await tick(page, "ต้องสั่ง Bulleit Bourbon");
    await page.getByRole("button", { name: "ส่งเข้ารายการต้องสั่ง (2)", exact: true }).click();
    await expect(toast(page, "ส่ง 2 รายการไปหน้า ต้องสั่งแล้ว")).toBeVisible();
    await goToStep(page, 4);
  }

  test("AC 12: confirm lines, one POST on a double click, back to no shift with the Toast", async ({ page }) => {
    await readyToClose(page);
    await footerButton(page, "ปิดกะ").click();
    const dialog = closeDialog(page);
    await expect(dialog.getByRole("heading", { name: "ปิดกะ 18:00?" })).toBeVisible();
    await expect(dialog.getByText("ปิดแล้วสรุปถูกล็อก แก้ไขไม่ได้", { exact: true })).toBeVisible();
    await expect(dialog.getByText("ยังไม่ตรวจ 1 รายการ — ขึ้นสถานะ ยังไม่ตรวจ ในสรุปของเจ้าของ")).toBeVisible();
    await expect(dialog.getByText("บิลค้าง 2 โต๊ะ ยกไปกะถัดไป", { exact: true })).toBeVisible();
    await expect(dialog.getByText("ส่งเข้ารายการต้องสั่งแล้ว 2 รายการ")).toBeVisible();
    await expect(dialog.getByText(/เช็กเอาท์/)).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "ยังไม่ปิด", exact: true })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC12-shift-close-confirm-1280.png` });
    await dialog.getByRole("button", { name: "ปิดกะ", exact: true }).dblclick();
    await expect(noShiftHeading(page)).toBeVisible();
    const closed = toast(page, "ปิดกะแล้ว · กะ 18:00");
    await expect(closed).toBeVisible();
    await expect(closed).toContainText("รวม ฿20,200.00 · ยังไม่ตรวจ 1");
    await expect(closed).not.toContainText("ประวัติกะ");
    expect(await closes(page)).toHaveLength(1);
    await page.screenshot({ path: `${PROOF}/AC12-shift-close-just-closed-1280.png` });
  });

  test("AC 12: closing shows the pending label", async ({ page }) => {
    await openStepper(page, ["delay"]);
    await goToStep(page, 4);
    await footerButton(page, "ปิดกะ").click();
    await closeDialog(page).getByRole("button", { name: "ปิดกะ", exact: true }).click();
    await expect(closeDialog(page).getByRole("button", { name: "กำลังปิดกะ…" })).toBeVisible();
    await expect(noShiftHeading(page)).toBeVisible();
  });

  test("AC 12: ticked but not sent warns in the dialog; ยังไม่ปิด sends nothing", async ({ page }) => {
    await openStepper(page);
    await goToStep(page, 3);
    await tick(page, "ต้องสั่ง Jim Beam");
    await tick(page, "ต้องสั่ง Bulleit Bourbon");
    await goToStep(page, 4);
    await footerButton(page, "ปิดกะ").click();
    const dialog = closeDialog(page);
    await expect(dialog.getByText("ติ๊ก 2 รายการแต่ยังไม่ได้ส่งเข้ารายการต้องสั่ง — กลับไปกดส่งก่อน หรือปิดโดยไม่ส่ง")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC12-shift-close-confirm-unsent-1280.png` });
    await dialog.getByRole("button", { name: "ยังไม่ปิด", exact: true }).click();
    await expect(closeDialog(page)).toHaveCount(0);
    expect(await closes(page)).toHaveLength(0);
    await expect(stepTitle(page, "④ สรุป + ปิดกะ")).toBeVisible();
  });

  test("AC 13: close fails → danger Alert in ④, the stepper stays", async ({ page }) => {
    await openStepper(page, ["closeError"]);
    await goToStep(page, 4);
    await footerButton(page, "ปิดกะ").click();
    await closeDialog(page).getByRole("button", { name: "ปิดกะ", exact: true }).click();
    await expect(page.getByText("ปิดกะไม่สำเร็จ — กะยังเปิดอยู่")).toBeVisible();
    await expect(page.getByText(/ไม่มีข้อมูลถูกบันทึก/)).toBeVisible();
    await expect(page.getByRole("button", { name: "ลองปิดอีกครั้ง" })).toBeVisible();
    await expect(stepTitle(page, "④ สรุป + ปิดกะ")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC13-shift-close-failed-1280.png` });
  });

  test("AC 13: close answered NO_OPEN_SHIFT → closed elsewhere, ปิดกะ disabled, ไปหน้าเปิดกะ refetches", async ({ page }) => {
    await openStepper(page, ["closeNoShift"]);
    await goToStep(page, 4);
    await footerButton(page, "ปิดกะ").click();
    await closeDialog(page).getByRole("button", { name: "ปิดกะ", exact: true }).click();
    await expect(page.getByText("กะนี้ถูกปิดแล้วจากอีกเครื่อง")).toBeVisible();
    await expect(page.getByText(/ยอดด้านล่างเป็นยอดก่อนปิด/)).toBeVisible();
    await expect(footerButton(page, "ปิดกะ")).toBeDisabled();
    await page.screenshot({ path: `${PROOF}/AC13-shift-close-no-shift-1280.png` });
    await page.getByRole("button", { name: "ไปหน้าเปิดกะ" }).click();
    await expect(noShiftHeading(page)).toBeVisible();
  });
});

test.describe("AC 14 — 1024 and 390", () => {
  test("1024 × 768 with long Thai text: no horizontal scroll on any step, names truncate with a tooltip", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await openStepper(page, ["longText"]);
    expect(await horizontalOverflow(page)).toBe(false);
    await page.screenshot({ path: `${PROOF}/AC14-shift-close-step1-1024.png` });
    await goToStep(page, 2);
    await expect(manualRow(page, "T3").getByTitle(new RegExp(LONG_WHO))).toBeVisible();
    expect(await horizontalOverflow(page)).toBe(false);
    await page.screenshot({ path: `${PROOF}/AC14-shift-close-step2-long-1024.png` });
    await goToStep(page, 3);
    await expect(stockList(page).getByTitle(LONG_ITEM)).toBeVisible();
    expect(await horizontalOverflow(page)).toBe(false);
    await page.screenshot({ path: `${PROOF}/AC14-shift-close-step3-long-1024.png` });
    await goToStep(page, 4);
    expect(await horizontalOverflow(page)).toBe(false);
    await page.screenshot({ path: `${PROOF}/AC14-shift-close-step4-1024.png` });
  });

  test("1024: the open state fits", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await openNoShift(page);
    expect(await horizontalOverflow(page)).toBe(false);
    await page.screenshot({ path: `${PROOF}/AC14-shift-open-1024.png` });
  });

  test("390: the open dialog is a bottom sheet", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openNoShift(page);
    expect(await horizontalOverflow(page)).toBe(false);
    await page.getByRole("button", { name: "เปิดกะ", exact: true }).click();
    const sheet = openDialog(page);
    await expect(sheet).toBeVisible();
    expect(await bottomOf(sheet)).toBeGreaterThanOrEqual(840);
    await page.screenshot({ path: `${PROOF}/AC14-shift-open-sheet-390.png` });
  });

  test("390: ① ② ④ fit with the step bar, and the confirm is a bottom sheet", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openStepper(page);
    await expect(steps(page).getByRole("button")).toHaveCount(4);
    expect(await horizontalOverflow(page)).toBe(false);
    await page.screenshot({ path: `${PROOF}/AC14-shift-close-step1-390.png` });
    await goToStep(page, 2);
    expect(await horizontalOverflow(page)).toBe(false);
    await page.screenshot({ path: `${PROOF}/AC14-shift-close-step2-390.png` });
    await goToStep(page, 4);
    expect(await horizontalOverflow(page)).toBe(false);
    await page.screenshot({ path: `${PROOF}/AC14-shift-close-step4-390.png` });
    await footerButton(page, "ปิดกะ").click();
    const sheet = closeDialog(page);
    await expect(sheet).toBeVisible();
    expect(await bottomOf(sheet)).toBeGreaterThanOrEqual(840);
    await page.screenshot({ path: `${PROOF}/AC14-shift-close-confirm-sheet-390.png` });
  });
});
