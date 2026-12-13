import { expect, test, type Locator, type Page } from "@playwright/test";

// BRIEF-136 AC 1–14 — a booking's deposit / fee taken on the POS and a cancelled booking's money refunded or forfeited,
// on the MSW mocks (BRIEF-116 / 129 fixtures + §6 `w6`). Clock: พฤ. 10 ธ.ค. 2569 19:56 Bangkok.
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

type ReservationsControl =
  | { kind: "layout"; layout: "bookings" | null }
  | { kind: "w6" }
  | { kind: "qrRefusal"; code: "PROMPTPAY_NOT_SET" | "PAYMENT_MODE_UNAVAILABLE" }
  | { kind: "slipRefusal"; code: "SLIP_ALREADY_USED" | "SLIP_AMOUNT_SHORT" | "SLIP_SERVICE_UNAVAILABLE" }
  | { kind: "paidElsewhere" };

type Role = "owner" | "staff" | "menu_writer";

const NOW = new Date("2026-12-10T12:56:00Z");
const PROOF = "../../.field-kit/proof";
const STORAGE = "pos-mock-reservations";

const bookingId = (n: number) => `b0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ID = { b: bookingId(4), c: bookingId(5), ploy: bookingId(17), kim: bookingId(18), nok: bookingId(19) };

// A 1×1 PNG, so resizeSlipImage can decode it in the browser.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const SLIP = { name: "slip.png", mimeType: "image/png", buffer: PNG };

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

const payment = (page: Page, id: string, kind: "deposit" | "fee", name: string) =>
  writes(page, "POST", new RegExp(`/api/reservations/${id}/${kind}/${name}$`));
const wholeBarCancels = (page: Page, id: string) => writes(page, "POST", new RegExp(`/api/reservations/whole-bar/${id}/cancel$`));

const list = (page: Page) => page.getByRole("table", { name: "รายการจอง" });
const rows = (page: Page) => list(page).getByRole("row").filter({ hasNot: page.getByRole("columnheader") });
// The guest name sits in its own element, so "คุณเอ" never matches "คุณเอฟ".
const row = (page: Page, guest: string) => rows(page).filter({ has: page.getByText(guest, { exact: true }) });
const card = (page: Page, guest: string) =>
  page.getByRole("list", { name: "รายการจอง" }).getByRole("listitem").filter({ has: page.getByText(guest, { exact: true }) });
const rangeButton = (page: Page, label: string) =>
  page.getByRole("group", { name: "ช่วงเวลา" }).getByRole("button", { name: label, exact: true });
const chips = (page: Page) => page.getByRole("group", { name: "ตัวกรองการจอง" });
const chip = (page: Page, label: string, count: number) => chips(page).getByRole("button", { name: new RegExp(`^${label}\\s*${count}$`) });
const resolveChip = (page: Page) => chips(page).getByRole("button", { name: /^รอคืน \/ ริบ/ });
const toast = (page: Page, title: string) => page.getByRole("alertdialog", { name: title, exact: true });
const alert = (scope: Locator, title: string) => scope.getByRole("alert").filter({ hasText: title });

const depositBadge = (scope: Locator, guest: string, amount: string) => scope.getByRole("button", { name: `รับมัดจำ ${guest} ฿${amount}`, exact: true });
const feeBadge = (scope: Locator, guest: string, amount: string) => scope.getByRole("button", { name: `รับค่าเหมาร้าน ${guest} ฿${amount}`, exact: true });
const sheet = (page: Page, title: string) => page.getByRole("dialog", { name: title, exact: true });
const tab = (dialog: Locator, name: string) => dialog.getByRole("tab", { name, exact: true });
const button = (dialog: Locator, name: string) => dialog.getByRole("button", { name, exact: true });
const noteInput = (dialog: Locator) => dialog.getByRole("textbox", { name: "หมายเหตุ", exact: true });
const slipInput = (dialog: Locator) => dialog.getByLabel("วางรูปสลิป หรือแตะเพื่อเลือก");

const C_SHEET = "มัดจำ ฿200.00 · คุณซี 2 คน";
const KIM_DIALOG = "มัดจำ ฿400.00 · คุณคิม 4 คน (ยกเลิกแล้ว)";

/** The bookings page, loaded: asserted so a missing screen fails here, not on a later click. */
async function openBookings(page: Page, controls: ReservationsControl[] = []) {
  await preset(page, [{ kind: "layout", layout: "bookings" }, ...controls]);
  await page.clock.setFixedTime(NOW);
  await page.goto("/pos/reservations");
  await expect(page.getByRole("heading", { level: 1, name: "การจอง · พฤ. 10 ธ.ค." })).toBeVisible();
}

async function openMonth(page: Page, controls: ReservationsControl[] = []) {
  await openBookings(page, controls);
  await rangeButton(page, "เดือนนี้").click();
  await expect(row(page, "คุณพลอย")).toBeVisible();
}

/** คุณซี's deposit sheet, its QR loaded. */
async function openCSheet(page: Page) {
  await depositBadge(row(page, "คุณซี"), "คุณซี", "200.00").click();
  const dialog = sheet(page, C_SHEET);
  await expect(dialog).toBeVisible();
  return dialog;
}

async function refuseSlip(page: Page, dialog: Locator, code: "SLIP_ALREADY_USED" | "SLIP_AMOUNT_SHORT" | "SLIP_SERVICE_UNAVAILABLE") {
  await control(page, { kind: "slipRefusal", code });
  await tab(dialog, "ตรวจสลิป").click();
  await slipInput(dialog).setInputFiles(SLIP);
  await button(dialog, "ตรวจสลิป").click();
}

async function openResolve(page: Page, guest: string, label: "คืน / ริบมัดจำ" | "คืน / ริบค่าเหมา", title: string) {
  await resolveChip(page).click();
  await row(page, guest).getByRole("button", { name: label, exact: true }).click();
  const dialog = sheet(page, title);
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("AC 1 — badges as buttons per role", () => {
  test("owner: a pending deposit is a button, a paid one plain text; a booked whole bar's deposit and fee are buttons", async ({ page }) => {
    await openBookings(page, [{ kind: "w6" }]);
    await expect(depositBadge(row(page, "คุณซี"), "คุณซี", "200.00")).toHaveText("มัดจำ ฿200 รอสลิป");
    await expect(row(page, "คุณบี")).toContainText("มัดจำ ฿600 จ่ายแล้ว");
    await expect(row(page, "คุณบี").getByRole("button", { name: /มัดจำ/ })).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC1-badges-owner.png` });

    await rangeButton(page, "เดือนนี้").click();
    const ploy = row(page, "คุณพลอย");
    await expect(depositBadge(ploy, "คุณพลอย", "3,000.00")).toHaveText("มัดจำ ฿3,000 รอสลิป");
    await expect(feeBadge(ploy, "คุณพลอย", "5,000.00")).toHaveText("ค่าเหมา ฿5,000 รอสลิป");
    await page.screenshot({ path: `${PROOF}/AC1-wholebar-badges-owner.png` });
  });

  test("staff: the deposit buttons, the fee as plain text", async ({ page }) => {
    await asRole(page, "staff");
    await openBookings(page, [{ kind: "w6" }]);
    await expect(depositBadge(row(page, "คุณซี"), "คุณซี", "200.00")).toBeVisible();
    await expect(row(page, "คุณบี").getByRole("button", { name: /มัดจำ/ })).toHaveCount(0);

    await rangeButton(page, "เดือนนี้").click();
    const ploy = row(page, "คุณพลอย");
    await expect(depositBadge(ploy, "คุณพลอย", "3,000.00")).toBeVisible();
    await expect(ploy).toContainText("ค่าเหมา ฿5,000 รอสลิป");
    await expect(ploy.getByRole("button", { name: /ค่าเหมา/ })).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC1-wholebar-badges-staff.png` });
  });

  test("menu_writer: the bookings page stays denied", async ({ page }) => {
    await asRole(page, "menu_writer");
    await preset(page, [{ kind: "layout", layout: "bookings" }, { kind: "w6" }]);
    await page.clock.setFixedTime(NOW);
    await page.goto("/pos/reservations");
    await expect(page.getByText("บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้")).toBeVisible();
    await expect(page.getByRole("button", { name: /^รับมัดจำ/ })).toHaveCount(0);
  });
});

test.describe("AC 2–6 — deposit sheet", () => {
  test("AC 2: the badge opens the sheet on the QR tab with one QR call", async ({ page }) => {
    await openBookings(page);
    const dialog = await openCSheet(page);
    await expect(dialog.getByRole("tab")).toHaveText(["QR PromptPay", "ตรวจสลิป", "บันทึกเอง"]);
    await expect(tab(dialog, "QR PromptPay")).toHaveAttribute("aria-selected", "true");
    await expect(dialog.getByRole("img", { name: "พร้อมเพย์" })).toBeVisible();
    await expect(dialog.getByText("฿200.00 (ล็อกยอด)")).toBeVisible();
    await expect(dialog.getByText("ส่งรูป QR ให้ลูกค้าทางแชท แล้วรอสลิป")).toBeVisible();
    for (const name of ["คัดลอกรูป QR", "ปิด", "รอสลิป"]) await expect(button(dialog, name)).toBeVisible();
    expect(await payment(page, ID.c, "deposit", "qr")).toHaveLength(1);
    await page.screenshot({ path: `${PROOF}/AC2-deposit-qr.png` });
  });

  test("AC 3: PromptPay not set — danger alert on the QR tab; the other tabs still work", async ({ page }) => {
    await openBookings(page, [{ kind: "qrRefusal", code: "PROMPTPAY_NOT_SET" }]);
    const dialog = await openCSheet(page);
    const refused = alert(dialog, "ยังไม่ได้ตั้งพร้อมเพย์ของร้าน");
    await expect(refused).toBeVisible();
    await expect(refused).toContainText("ให้เจ้าของตั้งใน ตั้งค่า › ร้าน › การชำระเงิน · ระหว่างนี้ใช้ บันทึกเอง");
    await page.screenshot({ path: `${PROOF}/AC3-qr-not-set.png` });
    await tab(dialog, "บันทึกเอง").click();
    await button(dialog, "บันทึกว่าจ่ายแล้ว").click();
    await expect(toast(page, "รับมัดจำแล้ว · คุณซี ฿200.00")).toBeVisible();
  });

  test("AC 3: payment mode unavailable — its own alert and the same hint", async ({ page }) => {
    await openBookings(page, [{ kind: "qrRefusal", code: "PAYMENT_MODE_UNAVAILABLE" }]);
    const dialog = await openCSheet(page);
    const refused = alert(dialog, "โหมดการชำระเงินนี้ยังไม่พร้อม");
    await expect(refused).toBeVisible();
    await expect(refused).toContainText("ให้เจ้าของตั้งใน ตั้งค่า › ร้าน › การชำระเงิน · ระหว่างนี้ใช้ บันทึกเอง");
  });

  test("AC 4: รอสลิป → ตรวจสลิป → a slip image → paid", async ({ page }) => {
    await openBookings(page);
    const dialog = await openCSheet(page);
    await button(dialog, "รอสลิป").click();
    await expect(tab(dialog, "ตรวจสลิป")).toHaveAttribute("aria-selected", "true");
    await expect(dialog.getByText("วางรูปสลิป หรือแตะเพื่อเลือก")).toBeVisible();
    await expect(button(dialog, "ตรวจสลิป")).toBeDisabled();
    await slipInput(dialog).setInputFiles(SLIP);
    await page.screenshot({ path: `${PROOF}/AC4-slip-chosen.png` });
    await button(dialog, "ตรวจสลิป").click();
    await expect(dialog.getByText("กำลังตรวจสลิป…")).toBeVisible();
    await expect(toast(page, "รับมัดจำแล้ว · คุณซี ฿200.00")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(row(page, "คุณซี")).toContainText("มัดจำ ฿200 จ่ายแล้ว");
    await expect(depositBadge(row(page, "คุณซี"), "คุณซี", "200.00")).toHaveCount(0);
    const sent = await payment(page, ID.c, "deposit", "slip");
    expect(sent).toHaveLength(1);
    expect(typeof sent[0]?.body?.image).toBe("string");
    await page.screenshot({ path: `${PROOF}/AC4-deposit-paid.png` });
  });

  test("AC 5: slip refusals — alert + hint, the image cleared, the tab stays", async ({ page }) => {
    await openBookings(page);
    const dialog = await openCSheet(page);
    const cases = [
      ["SLIP_ALREADY_USED", "สลิปนี้ใช้แล้ว"],
      ["SLIP_AMOUNT_SHORT", "ยอดในสลิปน้อยกว่ายอดที่ล็อก"],
      ["SLIP_SERVICE_UNAVAILABLE", "ตรวจสลิปไม่ได้ชั่วคราว"],
    ] as const;
    for (const [code, title] of cases) {
      await refuseSlip(page, dialog, code);
      const refused = alert(dialog, title);
      await expect(refused).toBeVisible();
      await expect(refused).toContainText("ขอสลิปใหม่จากลูกค้า หรือบันทึกเอง (ต้องใส่เหตุผล)");
      await expect(tab(dialog, "ตรวจสลิป")).toHaveAttribute("aria-selected", "true");
      await expect(button(dialog, "ตรวจสลิป")).toBeDisabled();
      if (code === "SLIP_ALREADY_USED") await page.screenshot({ path: `${PROOF}/AC5-slip-already-used.png` });
    }
    expect(await payment(page, ID.c, "deposit", "slip")).toHaveLength(3);
    await expect(dialog).toBeVisible();
  });

  test("AC 6: บันทึกเอง — โอน (ยืนยันเอง) records promptpay", async ({ page }) => {
    await openBookings(page);
    const dialog = await openCSheet(page);
    await tab(dialog, "บันทึกเอง").click();
    await expect(dialog.getByRole("radio", { name: "โอน (ยืนยันเอง)", exact: true })).toBeChecked();
    await page.screenshot({ path: `${PROOF}/AC6-record.png` });
    await button(dialog, "บันทึกว่าจ่ายแล้ว").click();
    await expect(toast(page, "รับมัดจำแล้ว · คุณซี ฿200.00")).toBeVisible();
    await expect(row(page, "คุณซี")).toContainText("มัดจำ ฿200 จ่ายแล้ว");
    const sent = await payment(page, ID.c, "deposit", "record");
    expect(sent.map((entry) => entry.body)).toEqual([{ method: "promptpay" }]);
  });

  test("AC 6: เงินสด with a note", async ({ page }) => {
    await openBookings(page);
    const dialog = await openCSheet(page);
    await tab(dialog, "บันทึกเอง").click();
    await dialog.getByRole("radio", { name: "เงินสด", exact: true }).check();
    await noteInput(dialog).fill("จ่ายหน้าร้าน");
    await button(dialog, "บันทึกว่าจ่ายแล้ว").click();
    await expect(toast(page, "รับมัดจำแล้ว · คุณซี ฿200.00")).toBeVisible();
    const sent = await payment(page, ID.c, "deposit", "record");
    expect(sent.map((entry) => entry.body)).toEqual([{ method: "cash", note: "จ่ายหน้าร้าน" }]);
  });

  test("AC 6: after a refused slip the note is required", async ({ page }) => {
    await openBookings(page);
    const dialog = await openCSheet(page);
    await refuseSlip(page, dialog, "SLIP_ALREADY_USED");
    await expect(alert(dialog, "สลิปนี้ใช้แล้ว")).toBeVisible();
    await tab(dialog, "บันทึกเอง").click();
    await button(dialog, "บันทึกว่าจ่ายแล้ว").click();
    await expect(dialog.getByText("ใส่เหตุผลที่บันทึกเอง")).toBeVisible();
    expect(await payment(page, ID.c, "deposit", "record")).toHaveLength(0);
    await page.screenshot({ path: `${PROOF}/AC6-record-reason-required.png` });
  });
});

test.describe("AC 7–8 — fee sheet and changed elsewhere", () => {
  test("AC 7: the owner takes คุณพลอย's whole-bar fee on the fee routes", async ({ page }) => {
    await openMonth(page, [{ kind: "w6" }]);
    await feeBadge(row(page, "คุณพลอย"), "คุณพลอย", "5,000.00").click();
    const dialog = sheet(page, "ค่าเหมาร้าน ฿5,000.00 · คุณพลอย 40 คน");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("tab")).toHaveText(["QR PromptPay", "ตรวจสลิป", "บันทึกเอง"]);
    await expect(dialog.getByText("฿5,000.00 (ล็อกยอด)")).toBeVisible();
    expect(await payment(page, ID.ploy, "fee", "qr")).toHaveLength(1);
    expect(await payment(page, ID.ploy, "deposit", "qr")).toHaveLength(0);
    await page.screenshot({ path: `${PROOF}/AC7-fee-sheet.png` });
    await tab(dialog, "บันทึกเอง").click();
    await button(dialog, "บันทึกว่าจ่ายแล้ว").click();
    await expect(toast(page, "รับค่าเหมาร้านแล้ว · คุณพลอย ฿5,000.00")).toBeVisible();
    await expect(row(page, "คุณพลอย")).toContainText("ค่าเหมา ฿5,000 จ่ายแล้ว");
    expect(await payment(page, ID.ploy, "fee", "record")).toHaveLength(1);
  });

  test("AC 8: a deposit paid elsewhere — Toast, sheet closed, list refetched", async ({ page }) => {
    await openBookings(page, [{ kind: "paidElsewhere" }]);
    const dialog = await openCSheet(page);
    await tab(dialog, "บันทึกเอง").click();
    await button(dialog, "บันทึกว่าจ่ายแล้ว").click();
    await expect(toast(page, "มัดจำนี้เปลี่ยนสถานะแล้ว")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(row(page, "คุณซี")).toContainText("มัดจำ ฿200 จ่ายแล้ว");
    await page.screenshot({ path: `${PROOF}/AC8-paid-elsewhere.png` });
  });
});

test.describe("AC 9–11 — รอคืน / ริบ", () => {
  test("AC 9: the owner's chip lists the cancelled paid booking; counts unchanged; staff see no chip", async ({ page }) => {
    await openBookings(page, [{ kind: "w6" }]);
    await expect(chip(page, "รอคืน / ริบ", 1)).toBeVisible();
    await expect(chips(page).getByRole("button").nth(4)).toHaveText(/^รอคืน \/ ริบ\s*1$/);
    await expect(chip(page, "ทั้งหมด", 7)).toHaveAttribute("aria-pressed", "true");
    await expect(chip(page, "รอยืนยัน", 1)).toBeVisible();
    await expect(chip(page, "จองแล้ว", 5)).toBeVisible();
    await expect(chip(page, "มาแล้ว", 1)).toBeVisible();
    await expect(row(page, "คุณคิม")).toHaveCount(0);

    await resolveChip(page).click();
    await expect(rows(page)).toHaveCount(1);
    const kim = row(page, "คุณคิม");
    for (const text of ["22:30", "T4", "มัดจำ ฿400 จ่ายแล้ว", "ยกเลิกแล้ว"]) await expect(kim).toContainText(text);
    await expect(kim.getByRole("button", { name: "คืน / ริบมัดจำ", exact: true })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC9-resolve-chip.png` });
  });

  test("AC 9: staff see no รอคืน / ริบ chip", async ({ page }) => {
    await asRole(page, "staff");
    await openBookings(page, [{ kind: "w6" }]);
    await expect(chip(page, "ทั้งหมด", 7)).toBeVisible();
    await expect(resolveChip(page)).toHaveCount(0);
  });

  test("AC 10: an owner cancel of a paid booking lands under the chip", async ({ page }) => {
    await openBookings(page);
    await expect(resolveChip(page)).toHaveCount(0);
    await row(page, "คุณบี").getByRole("button", { name: "เพิ่มเติม คุณบี (แก้ไข · ยกเลิก)" }).click();
    await page.getByRole("menu", { name: "เพิ่มเติม" }).getByRole("menuitem", { name: "ยกเลิกการจอง" }).click();
    const dialog = page.getByRole("dialog", { name: "ยกเลิกการจอง · คุณบี 6 คน" });
    await dialog.getByRole("button", { name: "ยกเลิกการจอง", exact: true }).click();
    await expect(row(page, "คุณบี")).toHaveCount(0);
    await expect(chip(page, "รอคืน / ริบ", 1)).toBeVisible();
    await resolveChip(page).click();
    await expect(row(page, "คุณบี")).toContainText("มัดจำ ฿600 จ่ายแล้ว");
  });

  test("AC 11: refund by transfer with a note; the chip hides and the filter returns to ทั้งหมด", async ({ page }) => {
    await openBookings(page, [{ kind: "w6" }]);
    const dialog = await openResolve(page, "คุณคิม", "คืน / ริบมัดจำ", KIM_DIALOG);
    await expect(dialog.getByText("จ่ายแล้ว — เลือกว่าจะทำอะไรกับมัดจำ")).toBeVisible();
    await expect(dialog.getByRole("radio", { name: "คืนมัดจำ", exact: true })).toBeChecked();
    await expect(dialog.getByRole("radio", { name: "ลูกค้ายกเลิก", exact: true })).toBeChecked();
    await expect(dialog.getByRole("radio", { name: "โอน", exact: true })).toBeChecked();
    await noteInput(dialog).fill("โอนคืนแล้ว");
    await page.screenshot({ path: `${PROOF}/AC11-resolve-refund.png` });
    await button(dialog, "คืนมัดจำ ฿400.00").click();
    await expect(toast(page, "คืนมัดจำแล้ว · คุณคิม ฿400.00")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(resolveChip(page)).toHaveCount(0);
    await expect(chip(page, "ทั้งหมด", 7)).toHaveAttribute("aria-pressed", "true");
    const sent = await payment(page, ID.kim, "deposit", "refund");
    expect(sent.map((entry) => entry.body)).toEqual([{ method: "transfer", note: "ลูกค้ายกเลิก · โอนคืนแล้ว" }]);
  });

  test("AC 11: forfeit for a no-show, no note", async ({ page }) => {
    await openBookings(page, [{ kind: "w6" }]);
    const dialog = await openResolve(page, "คุณคิม", "คืน / ริบมัดจำ", KIM_DIALOG);
    await dialog.getByRole("radio", { name: "ริบมัดจำ (รายได้อื่น)", exact: true }).check();
    await dialog.getByRole("radio", { name: "ไม่มา", exact: true }).check();
    await page.screenshot({ path: `${PROOF}/AC11-resolve-forfeit.png` });
    await button(dialog, "ริบมัดจำ ฿400.00").click();
    await expect(toast(page, "ริบมัดจำแล้ว · คุณคิม ฿400.00")).toBeVisible();
    const sent = await payment(page, ID.kim, "deposit", "forfeit");
    expect(sent.map((entry) => entry.body)).toEqual([{ note: "ไม่มา" }]);
  });

  test("AC 11: a refund needs a note", async ({ page }) => {
    await openBookings(page, [{ kind: "w6" }]);
    const dialog = await openResolve(page, "คุณคิม", "คืน / ริบมัดจำ", KIM_DIALOG);
    await button(dialog, "คืนมัดจำ ฿400.00").click();
    await expect(dialog.getByText("กรุณาระบุหมายเหตุการคืนเงิน")).toBeVisible();
    expect(await payment(page, ID.kim, "deposit", "refund")).toHaveLength(0);
  });
});

test.describe("AC 13–14 — whole bar", () => {
  test("AC 13: the owner cancels a booked whole bar from its [⋯]", async ({ page }) => {
    await openMonth(page, [{ kind: "w6" }]);
    const ploy = row(page, "คุณพลอย");
    await expect(ploy.getByRole("button", { name: "ลูกค้ามาแล้ว", exact: true })).toBeVisible();
    const more = ploy.getByRole("button", { name: "เพิ่มเติม คุณพลอย (ยกเลิกเหมาร้าน)", exact: true });
    await expect(more).toBeVisible();
    await more.click();
    await page.getByRole("menu", { name: "เพิ่มเติม" }).getByRole("menuitem", { name: "ยกเลิกเหมาร้าน" }).click();
    const dialog = sheet(page, "ยกเลิกเหมาร้าน · อา. 27 ธ.ค. คุณพลอย 40 คน");
    await expect(dialog.getByText("งานส่วนตัวในปฏิทินจะถูกยกเลิกด้วย")).toBeVisible();
    await expect(button(dialog, "ไม่ยกเลิก")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC13-wholebar-cancel.png` });
    await button(dialog, "ยกเลิกเหมาร้าน").click();
    await expect(toast(page, "ยกเลิกเหมาร้านแล้ว · คุณพลอย")).toBeVisible();
    await expect(row(page, "คุณพลอย")).toHaveCount(0);
    expect(await wholeBarCancels(page, ID.ploy)).toHaveLength(1);
    await expect(chip(page, "รอคืน / ริบ", 2)).toBeVisible();
  });

  test("AC 13: staff keep [ลูกค้ามาแล้ว] only", async ({ page }) => {
    await asRole(page, "staff");
    await openMonth(page, [{ kind: "w6" }]);
    const ploy = row(page, "คุณพลอย");
    await expect(ploy.getByRole("button", { name: "ลูกค้ามาแล้ว", exact: true })).toBeVisible();
    await expect(ploy.getByRole("button", { name: "เพิ่มเติม คุณพลอย (ยกเลิกเหมาร้าน)" })).toHaveCount(0);
  });

  test("AC 14: forfeit คุณนก's whole-bar fee from the chip; the deposit stays to resolve", async ({ page }) => {
    await openMonth(page, [{ kind: "w6" }]);
    await expect(chip(page, "รอคืน / ริบ", 2)).toBeVisible();
    const dialog = await openResolve(page, "คุณนก", "คืน / ริบค่าเหมา", "ค่าเหมาร้าน ฿5,000.00 · คุณนก 30 คน (ยกเลิกแล้ว)");
    await dialog.getByRole("radio", { name: "ริบค่าเหมาร้าน (รายได้อื่น)", exact: true }).check();
    await button(dialog, "ริบค่าเหมาร้าน ฿5,000.00").click();
    await expect(toast(page, "ริบค่าเหมาร้านแล้ว · คุณนก ฿5,000.00")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(rows(page)).toHaveCount(2);
    const sent = await payment(page, ID.nok, "fee", "forfeit");
    expect(sent.map((entry) => entry.body)).toEqual([{ note: "ลูกค้ายกเลิก" }]);
    const nok = row(page, "คุณนก");
    await expect(nok.getByRole("button", { name: "คืน / ริบมัดจำ", exact: true })).toBeVisible();
    await expect(nok.getByRole("button", { name: "คืน / ริบค่าเหมา", exact: true })).toHaveCount(0);
    await expect(chip(page, "รอคืน / ริบ", 2)).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC14-fee-forfeit.png` });
  });
});

test.describe("AC 12 — 390", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  async function expectSheet(page: Page, dialog: Locator) {
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    expect(box.width).toBeGreaterThanOrEqual(388);
    expect(Math.abs(box.y + box.height - 844)).toBeLessThanOrEqual(2);
    expect(await page.locator("main").evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true);
  }

  test("the deposit sheet is a bottom sheet; its tabs fit; main fits", async ({ page }) => {
    await openBookings(page);
    await depositBadge(card(page, "คุณซี"), "คุณซี", "200.00").click();
    const dialog = sheet(page, C_SHEET);
    await expect(dialog.getByRole("img", { name: "พร้อมเพย์" })).toBeVisible();
    await expectSheet(page, dialog);
    const tabs = dialog.getByRole("tablist");
    expect(await tabs.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC12-deposit-sheet-390.png` });
  });

  test("the resolve dialog is a bottom sheet; main fits", async ({ page }) => {
    await openBookings(page, [{ kind: "w6" }]);
    await resolveChip(page).click();
    await card(page, "คุณคิม").getByRole("button", { name: "คืน / ริบมัดจำ", exact: true }).click();
    const dialog = sheet(page, KIM_DIALOG);
    await expect(dialog).toBeVisible();
    await expectSheet(page, dialog);
    await page.screenshot({ path: `${PROOF}/AC12-resolve-390.png` });
  });
});
