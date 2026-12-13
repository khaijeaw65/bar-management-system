import { expect, test, type Locator, type Page } from "@playwright/test";

// BRIEF-116 AC 2–12, 17 — bookings on the MSW mocks (§6 fixtures). Clock: พฤ. 10 ธ.ค. 2569 19:56 Bangkok.
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

type ReservationsControl =
  | { kind: "listMode"; mode: "delay" | "error" | "empty" | null }
  | { kind: "layout"; layout: "bookings" | null }
  | { kind: "arriveSeatInUse" }
  | { kind: "refuseExtend" }
  | { kind: "arriveElsewhere"; id: string }
  | { kind: "extraSoonAt2025" };

type Role = "owner" | "staff" | "menu_writer";

const NOW = new Date("2026-12-10T12:56:00Z");
const PROOF = "../../.field-kit/proof";
const STORAGE = "pos-mock-reservations";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const bookingId = (n: number) => `b0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SEAT = {
  T1: "a0000000-0000-4000-8000-000000000001",
  T2: "a0000000-0000-4000-8000-000000000002",
  T3: "a0000000-0000-4000-8000-000000000003",
  T5: "a0000000-0000-4000-8000-000000000005",
  T6: "a0000000-0000-4000-8000-000000000006",
  T7: "a0000000-0000-4000-8000-000000000007",
};
const ID = { e: bookingId(1), f: bookingId(2), a: bookingId(3), b: bookingId(4), c: bookingId(5), g: bookingId(6), d: bookingId(7), h: bookingId(8) };

async function asRole(page: Page, role: Role) {
  await page.addInitScript((value) => sessionStorage.setItem("pos-mock-role", value), role);
}

/** Controls set before the first page load (the mock reads them from sessionStorage on every request). */
async function preset(page: Page, controls: ReservationsControl[]) {
  await page.addInitScript(
    ([key, value]) => sessionStorage.setItem(key, value),
    [STORAGE, JSON.stringify(controls)] as const,
  );
}

async function visit(page: Page, path: string) {
  await page.clock.setFixedTime(NOW);
  await page.goto(path);
}

async function expectReservationsMock(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => typeof (window as unknown as { __posMock?: { reservations?: unknown } }).__posMock?.reservations),
    )
    .toBe("object");
}

async function control(page: Page, value: ReservationsControl) {
  await expectReservationsMock(page);
  await page.evaluate(
    (arg) =>
      (window as unknown as { __posMock: { reservations: { control: (v: unknown) => void } } }).__posMock.reservations.control(arg),
    value,
  );
}

async function writes(page: Page, method: string, path: RegExp): Promise<WriteEntry[]> {
  await expectReservationsMock(page);
  const all = await page.evaluate(() =>
    (window as unknown as { __posMock: { reservations: { writes: () => WriteEntry[] } } }).__posMock.reservations.writes(),
  );
  return all.filter((entry) => entry.method === method && path.test(new URL(entry.url).pathname));
}

const creates = (page: Page) => writes(page, "POST", /\/api\/reservations$/);
const updates = (page: Page, id: string) => writes(page, "PATCH", new RegExp(`/api/reservations/${id}$`));
const action = (page: Page, id: string, name: string) => writes(page, "POST", new RegExp(`/api/reservations/${id}/${name}$`));

const rail = (page: Page) => page.getByRole("navigation", { name: "เมนูหลัก" });
const tabs = (page: Page) => page.getByRole("tablist", { name: "การจอง" }).getByRole("tab");
const list = (page: Page) => page.getByRole("table", { name: "รายการจอง" });
const rows = (page: Page) => list(page).getByRole("row").filter({ hasNot: page.getByRole("columnheader") });
// The guest name sits in its own element, so "คุณเอ" never matches "คุณเอฟ".
const row = (page: Page, guest: string) => rows(page).filter({ has: page.getByText(guest, { exact: true }) });
const rangeButton = (page: Page, label: string) =>
  page.getByRole("group", { name: "ช่วงเวลา" }).getByRole("button", { name: label, exact: true });
const chip = (page: Page, label: string, count: number) =>
  page.getByRole("group", { name: "ตัวกรองการจอง" }).getByRole("button", { name: new RegExp(`^${label}\\s*${count}$`) });
const newDialog = (page: Page) => page.getByRole("dialog", { name: "จองโต๊ะ (โทร / แชท)" });
const tableChip = (dialog: Locator, label: string) =>
  dialog.getByRole("group", { name: "โต๊ะ" }).getByRole("button", { name: new RegExp(`^${label}\\b`) });
const toast = (page: Page, title: string) => page.getByRole("alertdialog", { name: title, exact: true });
const moreButton = (page: Page, guest: string) => row(page, guest).getByRole("button", { name: `เพิ่มเติม ${guest} (แก้ไข · ยกเลิก)` });

/** The bookings page, loaded: asserted so a missing screen fails here, not on a later click. */
async function openBookings(page: Page, controls: ReservationsControl[] = []) {
  await preset(page, [{ kind: "layout", layout: "bookings" }, ...controls]);
  await visit(page, "/pos/reservations");
  await expect(page.getByRole("heading", { level: 1, name: "การจอง · พฤ. 10 ธ.ค." })).toBeVisible();
}

async function expectOrder(page: Page, guests: string[]) {
  await expect(rows(page)).toHaveCount(guests.length);
  for (const [index, guest] of guests.entries()) await expect(rows(page).nth(index)).toContainText(guest);
}

/** DD MM YYYY or HH MM typed into a date / time field's segments, starting at the first one. */
async function typeInto(dialog: Locator, group: string, digits: string) {
  await dialog.getByRole("group", { name: group, exact: true }).getByRole("spinbutton").first().click();
  await dialog.page().keyboard.type(digits);
}

const nameInput = (dialog: Locator) => dialog.getByRole("textbox", { name: "ชื่อลูกค้า", exact: true });
const headcountInput = (dialog: Locator) => dialog.getByLabel("จำนวนคน", { exact: true });
const noteInput = (dialog: Locator) => dialog.getByRole("textbox", { name: "หมายเหตุ", exact: true });

test.describe("AC 2, 17 — nav and permission", () => {
  test("owner: rail → bookings with all sub-tabs", async ({ page }) => {
    await visit(page, "/pos/tables");
    const link = rail(page).getByRole("link", { name: "การจอง" });
    await expect(link).toHaveAttribute("href", "/pos/reservations");
    await link.click();
    await expect(page).toHaveURL(/\/pos\/reservations$/);
    await expect(page.getByRole("heading", { level: 1, name: /^การจอง/ })).toBeVisible();
    await expect(tabs(page)).toHaveText(["การจอง", "อีเวนต์", "ตรวจตั๋ว"]);
    await expect(tabs(page).first()).toHaveAttribute("aria-selected", "true");
    await expect(link).toHaveAttribute("aria-current", "page");
    await page.screenshot({ path: `${PROOF}/AC2-bookings-owner.png` });
  });

  test("staff: bookings with two sub-tabs; the events URL is denied", async ({ page }) => {
    await asRole(page, "staff");
    await visit(page, "/pos/tables");
    await rail(page).getByRole("link", { name: "การจอง" }).click();
    await expect(page).toHaveURL(/\/pos\/reservations$/);
    await expect(tabs(page)).toHaveText(["การจอง", "ตรวจตั๋ว"]);
    await visit(page, "/pos/reservations/events");
    await expect(page.getByText("บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้")).toBeVisible();
  });

  test("menu_writer (no reservation:write): no rail link, no counter, no floor lines, denied page, no bookings call", async ({ page }) => {
    const calls: string[] = [];
    page.on("request", (request) => {
      if (/\/api\/reservations/.test(request.url())) calls.push(request.url());
    });
    await asRole(page, "menu_writer");
    await preset(page, [{ kind: "layout", layout: "bookings" }]);
    await visit(page, "/pos/tables");
    await expect(rail(page).getByRole("link", { name: "โต๊ะ" })).toBeVisible();
    await expect(page.getByRole("button", { name: "T5", exact: true })).toBeVisible();
    await expect(rail(page).getByRole("link", { name: "การจอง" })).toHaveCount(0);
    await expect(page.getByRole("banner").getByRole("button", { name: /การจองต้องดู/ })).toHaveCount(0);
    await expect(page.getByText(/^จอง \d\d:\d\d/)).toHaveCount(0);
    await visit(page, "/pos/reservations");
    await expect(page.getByText("บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้")).toBeVisible();
    expect(calls).toEqual([]);
    await page.screenshot({ path: `${PROOF}/AC17-bookings-denied.png` });
  });
});

test.describe("AC 3–5 — list", () => {
  test("loaded: header, range, chip counts, rows with warned first", async ({ page }) => {
    await openBookings(page);
    await expect(page.getByRole("button", { name: "จองโต๊ะ" })).toBeVisible();
    await expect(rangeButton(page, "วันนี้")).toHaveAttribute("aria-pressed", "true");
    await expect(chip(page, "ทั้งหมด", 7)).toHaveAttribute("aria-pressed", "true");
    await expect(chip(page, "รอยืนยัน", 1)).toBeVisible();
    await expect(chip(page, "จองแล้ว", 5)).toBeVisible();
    await expect(chip(page, "มาแล้ว", 1)).toBeVisible();
    await expectOrder(page, ["คุณเอฟ", "คุณบี", "คุณอี", "คุณเอ", "คุณซี", "คุณจี", "คุณดี"]);
    await expect(row(page, "คุณไอ")).toHaveCount(0);

    const b = row(page, "คุณบี");
    for (const text of ["20:00", "ปล่อย 21:30", "6 คน", "จากเว็บ", "T2 + T3", "มัดจำ ฿600 จ่ายแล้ว", "จองแล้ว", "อีก 5 นาที"]) {
      await expect(b).toContainText(text);
    }
    await expect(row(page, "คุณเอฟ")).toContainText("เลยเวลาปล่อย");
    await expect(row(page, "คุณซี")).toContainText("C3 + C4");
    await expect(row(page, "คุณซี")).toContainText("มัดจำ ฿200 รอสลิป");
    await expect(row(page, "คุณจี")).toContainText("ไม่เก็บมัดจำ");
    await expect(row(page, "คุณอี")).toContainText("มาแล้ว");
    await page.screenshot({ path: `${PROOF}/AC3-bookings-loaded.png` });
  });

  test("delayed: skeleton", async ({ page }) => {
    await preset(page, [{ kind: "listMode", mode: "delay" }]);
    await visit(page, "/pos/reservations");
    await expect(page.getByLabel("กำลังโหลดการจอง")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC3-bookings-skeleton.png` });
    await expect(list(page)).toBeVisible({ timeout: 10_000 });
  });

  test("500: danger Alert with retry", async ({ page }) => {
    await openBookings(page, [{ kind: "listMode", mode: "error" }]);
    const alert = page.getByRole("alert").filter({ hasText: "โหลดการจองไม่สำเร็จ" });
    await expect(alert).toContainText("การเตือน 5 นาทีหยุดจนกว่าจะโหลดได้ — ลองอีกครั้ง");
    await page.screenshot({ path: `${PROOF}/AC3-bookings-error.png` });
    await control(page, { kind: "listMode", mode: null });
    await alert.getByRole("button", { name: "ลองอีกครั้ง" }).click();
    await expect(row(page, "คุณบี")).toBeVisible();
  });

  test("no bookings: empty state", async ({ page }) => {
    await openBookings(page, [{ kind: "listMode", mode: "empty" }]);
    await expect(page.getByText("วันนี้ยังไม่มีการจอง")).toBeVisible();
    await expect(page.getByText("ลูกค้าโทร / แชทมา → กด จองโต๊ะ · คำขอจากหน้าเว็บจะขึ้นที่นี่ให้ยืนยัน")).toBeVisible();
    await expect(page.getByRole("button", { name: "จองโต๊ะ" })).toHaveCount(2);
    await page.screenshot({ path: `${PROOF}/AC3-bookings-empty.png` });
  });

  test("AC 4: 7 วัน and เดือนนี้ read one range each, dates in the time cell", async ({ page }) => {
    const queries: Array<{ from: string | null; to: string | null }> = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (request.method() === "GET" && url.pathname.endsWith("/api/reservations")) {
        queries.push({ from: url.searchParams.get("from"), to: url.searchParams.get("to") });
      }
    });
    await openBookings(page);
    await expect(row(page, "คุณบี")).toBeVisible();
    expect(queries).toContainEqual({ from: "2026-12-10T06:00:00+07:00", to: "2026-12-11T06:00:00+07:00" });

    await rangeButton(page, "7 วัน").click();
    await expect(rangeButton(page, "7 วัน")).toHaveAttribute("aria-pressed", "true");
    await expect(row(page, "คุณเอฟ")).toContainText("10 ธ.ค. 19:00");
    const week = { from: "2026-12-10T06:00:00+07:00", to: "2026-12-17T06:00:00+07:00" };
    expect(queries.filter((query) => query.from === week.from && query.to === week.to)).toHaveLength(1);

    await rangeButton(page, "เดือนนี้").click();
    const h = row(page, "คุณเอช");
    await expect(h).toContainText("26 ธ.ค. 19:00");
    await expect(h).toContainText("ถึง 02:00");
    const month = { from: "2026-12-01T06:00:00+07:00", to: "2027-01-01T06:00:00+07:00" };
    expect(queries.filter((query) => query.from === month.from && query.to === month.to)).toHaveLength(1);
    await page.screenshot({ path: `${PROOF}/AC4-bookings-month.png` });
  });

  test("AC 5: guest requests are counted under รอยืนยัน and carry their confirm action (W5)", async ({ page }) => {
    await openBookings(page);
    const d = row(page, "คุณดี");
    for (const text of ["จากเว็บ", "ยังไม่จัดโต๊ะ", "รอยืนยัน"]) await expect(d).toContainText(text);
    await expect(d.getByRole("button")).toHaveText(["ยืนยัน"]);
    await chip(page, "รอยืนยัน", 1).click();
    await expectOrder(page, ["คุณดี"]);

    await rangeButton(page, "เดือนนี้").click();
    const h = row(page, "คุณเอช");
    for (const text of ["จากเว็บ", "เหมาร้าน", "รอเจ้าของติดต่อกลับ"]) await expect(h).toContainText(text);
    await expect(h.getByRole("button")).toHaveText(["ยืนยันเหมาร้าน"]);
  });
});

test.describe("AC 6–8 — booking dialog", () => {
  test("AC 6: new booking (double click on save) → one POST, Toast, row", async ({ page }) => {
    await openBookings(page);
    await page.getByRole("button", { name: "จองโต๊ะ" }).click();
    const dialog = newDialog(page);
    await expect(dialog).toBeVisible();
    await expect(headcountInput(dialog)).toHaveValue("2");
    await nameInput(dialog).fill("คุณเค");
    await headcountInput(dialog).fill("4");
    await typeInto(dialog, "เวลา", "2100");
    await typeInto(dialog, "ปล่อยโต๊ะ", "2230");
    await tableChip(dialog, "T6").click();
    await page.screenshot({ path: `${PROOF}/AC6-booking-new.png` });
    await dialog.getByRole("button", { name: "บันทึกการจอง" }).dblclick();

    await expect(toast(page, "จองแล้ว · คุณเค 21:00")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(row(page, "คุณเค")).toHaveCount(1);
    await expect(row(page, "คุณเค")).toContainText("จองแล้ว");
    const sent = await creates(page);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.idempotencyKey).toMatch(UUID);
    const body = sent[0]?.body ?? {};
    expect(body).toMatchObject({ tableSeatIds: [SEAT.T6], guestName: "คุณเค", guestPhone: null, headcount: 4, note: null });
    expect(Date.parse(String(body.startsAt))).toBe(Date.parse("2026-12-10T21:00:00+07:00"));
    expect(Date.parse(String(body.releaseAt))).toBe(Date.parse("2026-12-10T22:30:00+07:00"));
  });

  test("AC 7: invalid form → inline messages and a count, no request", async ({ page }) => {
    await openBookings(page);
    await page.getByRole("button", { name: "จองโต๊ะ" }).click();
    const dialog = newDialog(page);
    await headcountInput(dialog).fill("0");
    await typeInto(dialog, "เวลา", "2100");
    await typeInto(dialog, "ปล่อยโต๊ะ", "2100");
    await dialog.getByRole("button", { name: "บันทึกการจอง" }).click();
    await expect(dialog.getByRole("alert").filter({ hasText: "ยังบันทึกไม่ได้" })).toContainText("ยังบันทึกไม่ได้ — แก้ 4 จุด");
    for (const message of ["กรุณากรอกชื่อลูกค้า", "จำนวนคนต้องอย่างน้อย 1", "กรุณาเลือกโต๊ะอย่างน้อย 1 โต๊ะ", "เวลาปล่อยโต๊ะต้องหลังเวลาจอง"]) {
      await expect(dialog.getByText(message)).toBeVisible();
    }
    await page.screenshot({ path: `${PROOF}/AC7-booking-invalid.png` });
    expect(await creates(page)).toEqual([]);
  });

  test("AC 7: a busy table is marked and warns, and still saves", async ({ page }) => {
    await openBookings(page);
    await page.getByRole("button", { name: "จองโต๊ะ" }).click();
    const dialog = newDialog(page);
    await expect(tableChip(dialog, "T1")).toContainText("(มีลูกค้า)");
    // Default start 20:00 overlaps คุณเอ on T5 (19:30 → 21:00).
    await expect(tableChip(dialog, "T5")).toContainText("(มีลูกค้า)");
    await expect(tableChip(dialog, "T6")).not.toContainText("(มีลูกค้า)");
    await nameInput(dialog).fill("คุณแอล");
    await tableChip(dialog, "T1").click();
    await expect(dialog.getByText("โต๊ะนี้มีลูกค้าหรือจองช่วงนั้นแล้ว — บันทึกได้ แต่ตรวจกับลูกค้าก่อน")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC7-booking-busy.png` });
    await dialog.getByRole("button", { name: "บันทึกการจอง" }).click();
    await expect(toast(page, "จองแล้ว · คุณแอล 20:00")).toBeVisible();
    expect(await creates(page)).toHaveLength(1);
  });

  test("AC 7: whole-bar conflict → danger Alert, form kept", async ({ page }) => {
    await openBookings(page);
    await page.getByRole("button", { name: "จองโต๊ะ" }).click();
    const dialog = newDialog(page);
    await nameInput(dialog).fill("คุณเอ็ม");
    await typeInto(dialog, "วัน", "19122026");
    await tableChip(dialog, "T6").click();
    await dialog.getByRole("button", { name: "บันทึกการจอง" }).click();
    const alert = dialog.getByRole("alert").filter({ hasText: "จองไม่ได้ — ช่วงเวลานี้มีงานเหมาร้าน" });
    await expect(alert).toContainText("เลือกวันอื่น หรือแจ้งลูกค้า");
    await expect(nameInput(dialog)).toHaveValue("คุณเอ็ม");
    await page.screenshot({ path: `${PROOF}/AC7-booking-conflict.png` });
  });

  test("AC 8: edit คุณเอ → prefilled, one whole-form PATCH, Toast", async ({ page }) => {
    await openBookings(page);
    await moreButton(page, "คุณเอ").click();
    await page.getByRole("menu", { name: "เพิ่มเติม" }).getByRole("menuitem", { name: "แก้ไขการจอง" }).click();
    const dialog = page.getByRole("dialog", { name: "แก้ไขการจอง · คุณเอ 4 คน" });
    await expect(nameInput(dialog)).toHaveValue("คุณเอ");
    await expect(noteInput(dialog)).toHaveValue("ขอโต๊ะริมหน้าต่าง");
    await expect(tableChip(dialog, "T5")).toHaveAttribute("aria-pressed", "true");
    await tableChip(dialog, "T5").click();
    await tableChip(dialog, "T6").click();
    await dialog.getByRole("button", { name: "บันทึก", exact: true }).click();

    await expect(toast(page, "บันทึกแล้ว")).toBeVisible();
    await expect(row(page, "คุณเอ")).toContainText("T6");
    const sent = await updates(page, ID.a);
    expect(sent).toHaveLength(1);
    const body = sent[0]?.body ?? {};
    expect(body).toMatchObject({ tableSeatIds: [SEAT.T6], guestName: "คุณเอ", guestPhone: "081-111-2222", headcount: 4, note: "ขอโต๊ะริมหน้าต่าง" });
    expect(Date.parse(String(body.startsAt))).toBe(Date.parse("2026-12-10T19:30:00+07:00"));
    expect(Date.parse(String(body.releaseAt))).toBe(Date.parse("2026-12-10T21:00:00+07:00"));
  });
});

test.describe("AC 9–12 — row actions", () => {
  test("AC 9: arrive with one table → Toast, มาแล้ว, the floor shows the guest", async ({ page }) => {
    await openBookings(page);
    await row(page, "คุณเอ").getByRole("button", { name: "ลูกค้ามาแล้ว" }).click();
    await expect(toast(page, "เปิด T5 · คุณเอ 4 คน")).toBeVisible();
    await expect(row(page, "คุณเอ")).toContainText("มาแล้ว");
    expect((await action(page, ID.a, "arrive")).map((entry) => entry.body)).toEqual([{ tableSeatId: SEAT.T5 }]);
    await rail(page).getByRole("link", { name: "โต๊ะ" }).click();
    await expect(page.getByRole("button", { name: /^T5/ })).toContainText("คุณเอ");
  });

  test("AC 9: several tables → chooser with the first preselected, arrive on the picked one", async ({ page }) => {
    await openBookings(page);
    await row(page, "คุณบี").getByRole("button", { name: "ลูกค้ามาแล้ว" }).click();
    const chooser = page.getByRole("dialog", { name: "เปิดโต๊ะไหน · คุณบี 6 คน" });
    await expect(chooser.getByRole("radio", { name: "T2" })).toBeChecked();
    await page.screenshot({ path: `${PROOF}/AC9-arrive-chooser.png` });
    await chooser.getByRole("radio", { name: "T3" }).check();
    await chooser.getByRole("button", { name: "เปิดโต๊ะ" }).click();
    await expect(toast(page, "เปิด T3 · คุณบี 6 คน")).toBeVisible();
    await expect(chooser).toHaveCount(0);
    expect((await action(page, ID.b, "arrive")).map((entry) => entry.body)).toEqual([{ tableSeatId: SEAT.T3 }]);
  });

  test("AC 9: seat in use keeps the chooser open with the message", async ({ page }) => {
    await openBookings(page, [{ kind: "arriveSeatInUse" }]);
    await row(page, "คุณบี").getByRole("button", { name: "ลูกค้ามาแล้ว" }).click();
    const chooser = page.getByRole("dialog", { name: "เปิดโต๊ะไหน · คุณบี 6 คน" });
    await chooser.getByRole("button", { name: "เปิดโต๊ะ" }).click();
    await expect(chooser.getByText("T2 มีลูกค้าอยู่ — เลือกโต๊ะอื่น")).toBeVisible();
    await expect(chooser).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC9-arrive-seat-in-use.png` });
  });

  test("AC 9: a row changed elsewhere → Toast and the list refetched", async ({ page }) => {
    await openBookings(page);
    await expect(row(page, "คุณเอ")).toContainText("จองแล้ว");
    await control(page, { kind: "arriveElsewhere", id: ID.a });
    await row(page, "คุณเอ").getByRole("button", { name: "ลูกค้ามาแล้ว" }).click();
    await expect(toast(page, "การจองนี้เปลี่ยนสถานะแล้ว")).toBeVisible();
    await expect(row(page, "คุณเอ")).toContainText("มาแล้ว");
    await expect(row(page, "คุณเอ").getByRole("button")).toHaveCount(0);
  });

  test("AC 10: extend a late row +30 → row, warning cleared, Toast", async ({ page }) => {
    await openBookings(page);
    await row(page, "คุณเอฟ").getByRole("button", { name: "ขยายเวลา" }).click();
    const menu = page.getByRole("menu", { name: "ขยายเวลา" });
    await expect(menu.getByRole("menuitem")).toHaveText([/\+15 นาที\s*ถึง 20:00/, /\+30 นาที\s*ถึง 20:15/, /\+60 นาที\s*ถึง 20:45/]);
    await page.screenshot({ path: `${PROOF}/AC10-extend-menu.png` });
    await menu.getByRole("menuitem", { name: /\+30 นาที/ }).click();
    await expect(toast(page, "ขยายเวลาแล้ว · ปล่อย 20:15")).toBeVisible();
    await expect(row(page, "คุณเอฟ")).toContainText("ปล่อย 20:15");
    await expect(row(page, "คุณเอฟ")).not.toContainText("เลยเวลาปล่อย");
    expect((await action(page, ID.f, "extend")).map((entry) => entry.body)).toEqual([{ minutes: 30 }]);
  });

  test("AC 10: server 400 → Toast with the server message", async ({ page }) => {
    await openBookings(page, [{ kind: "refuseExtend" }]);
    await row(page, "คุณเอฟ").getByRole("button", { name: "ขยายเวลา" }).click();
    await page.getByRole("menu", { name: "ขยายเวลา" }).getByRole("menuitem", { name: /\+60 นาที/ }).click();
    await expect(toast(page, "ขยายเวลาปล่อยโต๊ะได้ไม่เกิน 12 ชั่วโมงหลังเวลาจอง")).toBeVisible();
    await expect(row(page, "คุณเอฟ")).toContainText("ปล่อย 19:45");
  });

  test("AC 11: cancel with a paid deposit shows the PS1 note; without, no note", async ({ page }) => {
    await openBookings(page);
    await moreButton(page, "คุณบี").click();
    await page.getByRole("menu", { name: "เพิ่มเติม" }).getByRole("menuitem", { name: "ยกเลิกการจอง" }).click();
    const dialog = page.getByRole("dialog", { name: "ยกเลิกการจอง · คุณบี 6 คน" });
    await expect(dialog.getByText("มัดจำ ฿600.00 จ่ายแล้ว — เจ้าของคืนหรือริบได้ภายหลัง")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC11-cancel-deposit.png` });
    await dialog.getByRole("button", { name: "ยกเลิกการจอง", exact: true }).click();
    await expect(toast(page, "ยกเลิกการจองแล้ว")).toBeVisible();
    await expect(row(page, "คุณบี")).toHaveCount(0);
    expect(await action(page, ID.b, "cancel")).toHaveLength(1);

    await moreButton(page, "คุณเอ").click();
    await page.getByRole("menu", { name: "เพิ่มเติม" }).getByRole("menuitem", { name: "ยกเลิกการจอง" }).click();
    const plain = page.getByRole("dialog", { name: "ยกเลิกการจอง · คุณเอ 4 คน" });
    await expect(plain.getByRole("button", { name: "ยกเลิกการจอง", exact: true })).toBeVisible();
    await expect(plain.getByText(/มัดจำ/)).toHaveCount(0);
  });

  test("AC 12: action group per row kind", async ({ page }) => {
    await openBookings(page);
    await expect(row(page, "คุณเอ").getByRole("button")).toHaveText(["ลูกค้ามาแล้ว", "ขยายเวลา", ""]);
    await expect(moreButton(page, "คุณเอ")).toBeVisible();
    await expect(row(page, "คุณเอฟ").getByRole("button", { name: "ขยายเวลา" })).toBeVisible();
    await expect(row(page, "คุณเอฟ").getByRole("button", { name: "ลูกค้ามาแล้ว" })).toBeVisible();
    await expect(row(page, "คุณอี").getByRole("button")).toHaveCount(0);
    await expect(row(page, "คุณดี").getByRole("button")).toHaveText(["ยืนยัน"]);

    // A booked whole bar (ส. 19 ธ.ค., only in เดือนนี้): arrive only, the chooser lists every active table.
    await rangeButton(page, "เดือนนี้").click();
    const wholeBar = row(page, "คุณเจ");
    await expect(wholeBar.getByRole("button")).toHaveText(["ลูกค้ามาแล้ว", ""]);
    await wholeBar.getByRole("button", { name: "ลูกค้ามาแล้ว" }).click();
    const chooser = page.getByRole("dialog", { name: "เปิดโต๊ะไหน · คุณเจ 30 คน" });
    await expect(chooser.getByRole("radio")).toHaveCount(11);
    await chooser.getByRole("button", { name: "ยกเลิก" }).click();
    await expect(chooser).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC12-action-groups.png` });
  });
});
