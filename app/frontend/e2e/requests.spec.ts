import { expect, test, type Locator, type Page } from "@playwright/test";

// BRIEF-129 AC 2–13 — guest requests confirmed / declined on the MSW mocks (BRIEF-116 §6 fixtures + §6 `w5`).
// Clock: พฤ. 10 ธ.ค. 2569 19:56 Bangkok. Venue mock depositPerHead "100.00".
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

type ReservationsControl =
  | { kind: "layout"; layout: "bookings" | null }
  | { kind: "w5" }
  | { kind: "requestTakenElsewhere"; id: string }
  | { kind: "ticketedOn2612" }
  | { kind: "overlapLate" }
  | { kind: "refuseConfirmRelease" };

type Role = "owner" | "staff";

const NOW = new Date("2026-12-10T12:56:00Z");
const PROOF = "../../.field-kit/proof";
const STORAGE = "pos-mock-reservations";

const bookingId = (n: number) => `b0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SEAT = { T6: "a0000000-0000-4000-8000-000000000006" };
const ID = { d: bookingId(7), h: bookingId(8), u: bookingId(15), v: bookingId(16) };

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

const confirms = (page: Page, id: string) => writes(page, "POST", new RegExp(`/api/reservations/${id}/confirm$`));
const declines = (page: Page, id: string) => writes(page, "POST", new RegExp(`/api/reservations/${id}/decline$`));
const wholeBarConfirms = (page: Page, id: string) => writes(page, "POST", new RegExp(`/api/reservations/whole-bar/${id}/confirm$`));

const list = (page: Page) => page.getByRole("table", { name: "รายการจอง" });
const rows = (page: Page) => list(page).getByRole("row").filter({ hasNot: page.getByRole("columnheader") });
// The guest name sits in its own element, so "คุณเอ" never matches "คุณเอฟ".
const row = (page: Page, guest: string) => rows(page).filter({ has: page.getByText(guest, { exact: true }) });
const card = (page: Page, guest: string) =>
  page.getByRole("list", { name: "รายการจอง" }).getByRole("listitem").filter({ has: page.getByText(guest, { exact: true }) });
const rangeButton = (page: Page, label: string) =>
  page.getByRole("group", { name: "ช่วงเวลา" }).getByRole("button", { name: label, exact: true });
const chip = (page: Page, label: string, count: number) =>
  page.getByRole("group", { name: "ตัวกรองการจอง" }).getByRole("button", { name: new RegExp(`^${label}\\s*${count}$`) });
const toast = (page: Page, title: string) => page.getByRole("alertdialog").filter({ hasText: title });
const alert = (scope: Locator, title: string) => scope.getByRole("alert").filter({ hasText: title });

const confirmDialog = (page: Page, guest: string, head: number) => page.getByRole("dialog", { name: `ยืนยันคำขอ · ${guest} ${head} คน` });
const wholeBarDialog = (page: Page, day: string) => page.getByRole("dialog", { name: `ยืนยันเหมาร้าน · ${day}` });
const tableChip = (dialog: Locator, label: string) =>
  dialog.getByRole("group", { name: "เลือกโต๊ะ / ที่นั่ง" }).getByRole("button", { name: new RegExp(`^${label}\\b`) });
const depositInput = (dialog: Locator) => dialog.getByRole("textbox", { name: /^มัดจำ/ });
const feeInput = (dialog: Locator) => dialog.getByRole("textbox", { name: /^ค่าเหมาร้าน/ });
const overlapRows = (dialog: Locator) => dialog.getByRole("listitem");
const overlapRow = (dialog: Locator, text: string) => overlapRows(dialog).filter({ hasText: text });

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
  await expect(row(page, "คุณเอช")).toBeVisible();
}

/** HH MM or DD MM YYYY typed into a time / date field's segments, starting at the first one. */
async function typeInto(dialog: Locator, group: string, digits: string) {
  await dialog.getByRole("group", { name: group, exact: true }).getByRole("spinbutton").first().click();
  await dialog.page().keyboard.type(digits);
}

async function expectClock(dialog: Locator, group: string, hours: string, minutes: string) {
  const segments = dialog.getByRole("group", { name: group, exact: true }).getByRole("spinbutton");
  await expect(segments.nth(0)).toHaveAttribute("aria-valuenow", hours);
  await expect(segments.nth(1)).toHaveAttribute("aria-valuenow", minutes);
}

async function openConfirmD(page: Page): Promise<Locator> {
  await row(page, "คุณดี").getByRole("button", { name: "ยืนยัน", exact: true }).click();
  const dialog = confirmDialog(page, "คุณดี", 6);
  await expect(dialog).toBeVisible();
  return dialog;
}

async function openWholeBarH(page: Page): Promise<Locator> {
  await row(page, "คุณเอช").getByRole("button", { name: "ยืนยันเหมาร้าน", exact: true }).click();
  const dialog = wholeBarDialog(page, "ส. 26 ธ.ค.");
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("AC 2 — request rows", () => {
  test("owner: seat request shows its starting deposit and ยืนยัน; whole-bar request — and ยืนยันเหมาร้าน", async ({ page }) => {
    await openBookings(page);
    const d = row(page, "คุณดี");
    await expect(d).toContainText("ค่าเริ่ม ฿600");
    await expect(d.getByRole("button")).toHaveText(["ยืนยัน"]);
    await rangeButton(page, "เดือนนี้").click();
    const h = row(page, "คุณเอช");
    await expect(h).toContainText("—");
    await expect(h).not.toContainText("ไม่เก็บมัดจำ");
    await expect(h.getByRole("button")).toHaveText(["ยืนยันเหมาร้าน"]);
    await expect(row(page, "คุณดี").getByRole("button")).toHaveText(["ยืนยัน"]);
    await page.screenshot({ path: `${PROOF}/AC2-requests-owner.png` });
  });

  test("staff: ยืนยัน on the seat request, no button on the whole-bar request", async ({ page }) => {
    await asRole(page, "staff");
    await openBookings(page);
    await expect(row(page, "คุณดี")).toContainText("ค่าเริ่ม ฿600");
    await expect(row(page, "คุณดี").getByRole("button")).toHaveText(["ยืนยัน"]);
    await rangeButton(page, "เดือนนี้").click();
    const h = row(page, "คุณเอช");
    await expect(h).toContainText("—");
    await expect(h.getByRole("button")).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC2-requests-staff.png` });
  });
});

test.describe("AC 3–7 — confirm request dialog", () => {
  test("AC 3: dialog texts, busy chips, release and deposit pre-filled", async ({ page }) => {
    await openBookings(page);
    const dialog = await openConfirmD(page);
    await expect(dialog).toContainText("คำขอจากเว็บ · วันนี้ 21:00 · 081-222-3333");
    for (const label of ["T1", "T2", "T3", "C1", "C2", "C3", "C4"]) await expect(tableChip(dialog, label)).toContainText("(มีลูกค้า)");
    for (const label of ["T4", "T5", "T6", "T7"]) await expect(tableChip(dialog, label)).not.toContainText("(มีลูกค้า)");
    await expectClock(dialog, "ปล่อยโต๊ะ", "22", "30");
    await expect(depositInput(dialog)).toHaveValue("600.00");
    await expect(dialog.getByText("ค่าเริ่ม ฿100 × 6 คน = ฿600.00 · ใส่ 0 ได้ (เพื่อน / ลูกค้าประจำ)")).toBeVisible();
    await expect(dialog.getByRole("button")).toContainText(["ยกเลิก", "ปฏิเสธ", "ยืนยัน"]);
    await page.screenshot({ path: `${PROOF}/AC3-confirm-request.png` });
  });

  test("AC 4: pick T6 → ยืนยัน (double click) → one POST, Toast, row booked with a pending deposit, counts", async ({ page }) => {
    await openBookings(page);
    const dialog = await openConfirmD(page);
    await tableChip(dialog, "T6").click();
    await expect(tableChip(dialog, "T6")).toHaveAttribute("aria-pressed", "true");
    await dialog.getByRole("button", { name: "ยืนยัน", exact: true }).dblclick();

    await expect(toast(page, "ยืนยันแล้ว · คุณดี 21:00")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(row(page, "คุณดี")).toContainText("จองแล้ว");
    await expect(row(page, "คุณดี")).toContainText("มัดจำ ฿600 รอสลิป");
    await expect(chip(page, "รอยืนยัน", 0)).toBeVisible();
    await expect(chip(page, "จองแล้ว", 6)).toBeVisible();
    const sent = await confirms(page, ID.d);
    expect(sent).toHaveLength(1);
    const body = sent[0]?.body ?? {};
    expect(Object.keys(body).sort()).toEqual(["depositAmount", "releaseAt", "tableSeatIds"]);
    expect(body).toMatchObject({ tableSeatIds: [SEAT.T6], depositAmount: "600.00" });
    expect(Date.parse(String(body.releaseAt))).toBe(Date.parse("2026-12-10T22:30:00+07:00"));
    await page.screenshot({ path: `${PROOF}/AC4-confirm-saved.png` });
  });

  test("AC 5: deposit 0 → body 0.00 and the row reads ไม่เก็บมัดจำ", async ({ page }) => {
    await openBookings(page);
    const dialog = await openConfirmD(page);
    await tableChip(dialog, "T6").click();
    await depositInput(dialog).fill("0");
    await dialog.getByRole("button", { name: "ยืนยัน", exact: true }).click();
    await expect(toast(page, "ยืนยันแล้ว · คุณดี 21:00")).toBeVisible();
    await expect(row(page, "คุณดี")).toContainText("ไม่เก็บมัดจำ");
    const sent = await confirms(page, ID.d);
    expect(sent.map((entry) => entry.body?.depositAmount)).toEqual(["0.00"]);
  });

  test("AC 5: no table, a bad amount and release at the start → inline messages and a count, no request", async ({ page }) => {
    await openBookings(page);
    const dialog = await openConfirmD(page);
    await depositInput(dialog).fill("abc");
    await typeInto(dialog, "ปล่อยโต๊ะ", "2100");
    await dialog.getByRole("button", { name: "ยืนยัน", exact: true }).click();
    await expect(alert(dialog, "ยังยืนยันไม่ได้")).toContainText("ยังยืนยันไม่ได้ — แก้ 3 จุด");
    for (const message of ["กรุณาเลือกโต๊ะอย่างน้อย 1 โต๊ะ", "จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง", "เวลาปล่อยโต๊ะต้องหลังเวลาจอง"]) {
      await expect(dialog.getByText(message)).toBeVisible();
    }
    await page.screenshot({ path: `${PROOF}/AC5-confirm-invalid.png` });
    expect(await confirms(page, ID.d)).toEqual([]);
  });

  test("AC 5: server 400 → danger Alert with the server message, form kept", async ({ page }) => {
    await openBookings(page, [{ kind: "refuseConfirmRelease" }]);
    const dialog = await openConfirmD(page);
    await tableChip(dialog, "T6").click();
    await dialog.getByRole("button", { name: "ยืนยัน", exact: true }).click();
    await expect(alert(dialog, "ขยายเวลาปล่อยโต๊ะได้ไม่เกิน 12 ชั่วโมงหลังเวลาจอง")).toBeVisible();
    await expect(dialog).toBeVisible();
    await expect(tableChip(dialog, "T6")).toHaveAttribute("aria-pressed", "true");
    await expect(depositInput(dialog)).toHaveValue("600.00");
    expect(await confirms(page, ID.d)).toHaveLength(1);
  });

  test("AC 6: ปฏิเสธ → one decline, Toast with the call-back hint, the row leaves", async ({ page }) => {
    await openBookings(page);
    const dialog = await openConfirmD(page);
    await dialog.getByRole("button", { name: "ปฏิเสธ", exact: true }).click();
    const done = toast(page, "ปฏิเสธคำขอแล้ว · คุณดี");
    await expect(done).toBeVisible();
    await expect(done).toContainText("แจ้งลูกค้าทางโทรศัพท์ / แชท");
    await expect(dialog).toHaveCount(0);
    await expect(row(page, "คุณดี")).toHaveCount(0);
    await expect(chip(page, "รอยืนยัน", 0)).toBeVisible();
    expect(await declines(page, ID.d)).toHaveLength(1);
    await page.screenshot({ path: `${PROOF}/AC6-request-declined.png` });
  });

  test("AC 7: a request on a booked whole-bar night → danger Alert, form kept, ปฏิเสธ works", async ({ page }) => {
    await openMonth(page, [{ kind: "w5" }]);
    await row(page, "คุณยู").getByRole("button", { name: "ยืนยัน", exact: true }).click();
    const dialog = confirmDialog(page, "คุณยู", 4);
    await expect(dialog).toContainText('คำขอจากเว็บ · 19 ธ.ค. 20:00 · 081-444-5555 · "ขอนั่งใกล้เวที"');
    await tableChip(dialog, "T6").click();
    await dialog.getByRole("button", { name: "ยืนยัน", exact: true }).click();
    const conflict = alert(dialog, "ยืนยันไม่ได้ — ช่วงเวลานี้มีงานเหมาร้าน");
    await expect(conflict).toContainText("ส. 19 ธ.ค. ยืนยันเหมาร้านแล้ว · กด ปฏิเสธ แล้วแจ้งลูกค้าให้เลือกวันอื่น");
    await expect(tableChip(dialog, "T6")).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({ path: `${PROOF}/AC7-confirm-conflict.png` });
    await dialog.getByRole("button", { name: "ปฏิเสธ", exact: true }).click();
    await expect(toast(page, "ปฏิเสธคำขอแล้ว · คุณยู")).toBeVisible();
    await expect(row(page, "คุณยู")).toHaveCount(0);
    expect(await declines(page, ID.u)).toHaveLength(1);
  });

  test("AC 7: answered on another device → warning Alert, both actions disabled, list refetched", async ({ page }) => {
    await openBookings(page);
    await expect(row(page, "คุณดี")).toContainText("รอยืนยัน");
    await control(page, { kind: "requestTakenElsewhere", id: ID.d });
    const dialog = await openConfirmD(page);
    await tableChip(dialog, "T6").click();
    await dialog.getByRole("button", { name: "ยืนยัน", exact: true }).click();
    const taken = alert(dialog, "คำขอนี้ไม่ได้รอยืนยันแล้ว");
    await expect(taken).toContainText("มีคนยืนยันหรือปฏิเสธไปแล้วจากอีกเครื่อง — กด ยกเลิก แล้วดูสถานะล่าสุดในรายการ");
    await expect(dialog.getByRole("button", { name: "ยืนยัน", exact: true })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "ปฏิเสธ", exact: true })).toBeDisabled();
    await page.screenshot({ path: `${PROOF}/AC7-confirm-not-pending.png` });
    await dialog.getByRole("button", { name: "ยกเลิก", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row(page, "คุณดี")).toContainText("จองแล้ว");
    await expect(row(page, "คุณดี")).toContainText("T6");
  });
});

test.describe("AC 8–12 — whole-bar confirm (owner)", () => {
  test("AC 8: no table bookings that night → fee and deposit → one POST, Toast, row booked", async ({ page }) => {
    await openMonth(page);
    const dialog = await openWholeBarH(page);
    await expect(dialog).toContainText("คุณเอช · งานเลี้ยงบริษัท 25 คน · 19:00–02:00 · คำขอจากเว็บ");
    await expect(dialog).toContainText("ยืนยันแล้ว: ปิดรับจองโต๊ะ + ขายตั๋วที่ทับช่วงนี้ · หน้าเว็บขึ้น ปิดรับลูกค้าทั่วไป · ปฏิทินขึ้น Private");
    await expect(overlapRows(dialog)).toHaveCount(0);
    await feeInput(dialog).fill("5000");
    await depositInput(dialog).fill("3000");
    await page.screenshot({ path: `${PROOF}/AC8-wholebar-confirm.png` });
    await dialog.getByRole("button", { name: "ยืนยันเหมาร้าน", exact: true }).dblclick();

    await expect(toast(page, "ยืนยันเหมาร้านแล้ว · ส. 26 ธ.ค. คุณเอช")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(row(page, "คุณเอช")).toContainText("จองแล้ว");
    const sent = await wholeBarConfirms(page, ID.h);
    expect(sent.map((entry) => entry.body)).toEqual([{ feeAmount: "5000.00", depositAmount: "3000.00" }]);
    await page.screenshot({ path: `${PROOF}/AC8-wholebar-saved.png` });
  });

  test("AC 8: empty fee and deposit → inline messages, no request", async ({ page }) => {
    await openMonth(page);
    const dialog = await openWholeBarH(page);
    await dialog.getByRole("button", { name: "ยืนยันเหมาร้าน", exact: true }).click();
    await expect(dialog.getByText("ใส่จำนวนเงิน (0 ได้)")).toHaveCount(2);
    await expect(alert(dialog, "ยังยืนยันไม่ได้")).toContainText("ยังยืนยันไม่ได้ — แก้ 2 จุด");
    expect(await wholeBarConfirms(page, ID.h)).toEqual([]);
  });

  test("AC 9–10: two table bookings that night → cancel one, move the other, then confirm (journey-4)", async ({ page }) => {
    await openMonth(page, [{ kind: "w5" }]);
    const dialog = await openWholeBarH(page);
    const warn = alert(dialog, "มีการจองโต๊ะ 2 รายการในคืนนั้น");
    await expect(warn).toContainText("ยกเลิกหรือย้ายวันทุกรายการก่อน แล้วจึงยืนยันเหมาร้าน · ลูกค้าที่จ่ายมัดจำแล้วจะไปขั้นคืน / ริบมัดจำ");
    await expect(dialog.getByText("การจองโต๊ะคืนนั้น (เวลา · ชื่อ · ที่นั่ง · มัดจำ)")).toBeVisible();
    await expect(overlapRows(dialog)).toHaveCount(2);
    const p = overlapRow(dialog, "19:30 · คุณพี");
    const q = overlapRow(dialog, "21:00 · คุณคิว");
    await expect(p).toContainText("T4 · มัดจำ ฿400 จ่ายแล้ว");
    await expect(q).toContainText("C1 + C2 · ไม่เก็บมัดจำ");
    for (const item of [p, q]) await expect(item.getByRole("button")).toHaveText(["ยกเลิก", "ย้ายวัน"]);
    await expect(dialog.getByRole("button", { name: "ยืนยันเหมาร้าน (เหลือ 2 รายการ)" })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "ปฏิเสธ", exact: true })).toBeEnabled();
    await feeInput(dialog).fill("5000");
    await depositInput(dialog).fill("3000");
    await page.screenshot({ path: `${PROOF}/AC9-wholebar-overlaps-2.png` });

    await p.getByRole("button", { name: "ยกเลิก" }).click();
    const cancel = page.getByRole("dialog", { name: "ยกเลิกการจอง · คุณพี 4 คน" });
    await cancel.getByRole("button", { name: "ยกเลิกการจอง", exact: true }).click();
    await expect(toast(page, "ยกเลิกการจองแล้ว")).toBeVisible();
    await expect(dialog).toContainText("ยกเลิก คุณพี แล้ว · เหลือ 1 รายการ");
    await expect(overlapRows(dialog)).toHaveCount(1);
    await expect(dialog.getByRole("button", { name: "ยืนยันเหมาร้าน (เหลือ 1 รายการ)" })).toBeDisabled();
    await expect(feeInput(dialog)).toHaveValue("5000");
    await page.screenshot({ path: `${PROOF}/AC10-wholebar-overlaps-1.png` });

    await overlapRow(dialog, "21:00 · คุณคิว").getByRole("button", { name: "ย้ายวัน" }).click();
    const edit = page.getByRole("dialog", { name: "แก้ไขการจอง · คุณคิว 2 คน" });
    await typeInto(edit, "วัน", "25122026");
    await edit.getByRole("button", { name: "บันทึก", exact: true }).click();
    await expect(toast(page, "บันทึกแล้ว")).toBeVisible();
    await expect(dialog).toContainText("จัดการครบแล้ว: ยกเลิก คุณพี · ย้าย คุณคิว — ยืนยันเหมาร้านได้");
    await expect(overlapRows(dialog)).toHaveCount(0);
    await expect(feeInput(dialog)).toHaveValue("5000");
    await expect(depositInput(dialog)).toHaveValue("3000");
    const confirm = dialog.getByRole("button", { name: "ยืนยันเหมาร้าน", exact: true });
    await expect(confirm).toBeEnabled();
    await page.screenshot({ path: `${PROOF}/AC10-wholebar-overlaps-0.png` });

    await confirm.click();
    await expect(toast(page, "ยืนยันเหมาร้านแล้ว · ส. 26 ธ.ค. คุณเอช")).toBeVisible();
    const sent = await wholeBarConfirms(page, ID.h);
    expect(sent.map((entry) => entry.body)).toEqual([{ feeAmount: "5000.00", depositAmount: "3000.00" }]);
    const moved = await writes(page, "PATCH", new RegExp(`/api/reservations/${bookingId(14)}$`));
    expect(moved).toHaveLength(1);
    expect(Date.parse(String(moved[0]?.body?.startsAt))).toBe(Date.parse("2026-12-25T21:00:00+07:00"));
    expect(await writes(page, "POST", new RegExp(`/api/reservations/${bookingId(13)}/cancel$`))).toHaveLength(1);
  });

  test("AC 11: a booked whole bar that night → danger Alert, confirm disabled, ปฏิเสธ works", async ({ page }) => {
    await openMonth(page, [{ kind: "w5" }]);
    await row(page, "คุณวี").getByRole("button", { name: "ยืนยันเหมาร้าน", exact: true }).click();
    const dialog = wholeBarDialog(page, "ส. 19 ธ.ค.");
    await expect(dialog).toContainText("คุณวี · งานวันเกิด 40 คน · 18:00–23:00 · คำขอจากเว็บ");
    await expect(alert(dialog, "มีงานเหมาร้านที่ยืนยันแล้วในช่วงนี้")).toContainText("ปฏิเสธคำขอนี้ หรือคุยกับลูกค้าเปลี่ยนวัน");
    await expect(overlapRows(dialog)).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: /^ยืนยันเหมาร้าน/ })).toBeDisabled();
    await page.screenshot({ path: `${PROOF}/AC11-wholebar-conflict.png` });
    await dialog.getByRole("button", { name: "ปฏิเสธ", exact: true }).click();
    await expect(toast(page, "ปฏิเสธคำขอแล้ว · คุณวี")).toBeVisible();
    await expect(row(page, "คุณวี")).toHaveCount(0);
    expect(await declines(page, ID.v)).toHaveLength(1);
  });

  test("AC 11: a ticketed event that night (409, no overlaps) → danger Alert, form kept", async ({ page }) => {
    await openMonth(page, [{ kind: "ticketedOn2612" }]);
    const dialog = await openWholeBarH(page);
    await feeInput(dialog).fill("5000");
    await depositInput(dialog).fill("3000");
    await dialog.getByRole("button", { name: "ยืนยันเหมาร้าน", exact: true }).click();
    await expect(alert(dialog, "ยืนยันไม่ได้ — มีอีเวนต์ขายตั๋วในช่วงนี้")).toContainText("ปฏิเสธคำขอนี้ หรือเลื่อนอีเวนต์ก่อน");
    await expect(feeInput(dialog)).toHaveValue("5000");
    await expect(depositInput(dialog)).toHaveValue("3000");
    await page.screenshot({ path: `${PROOF}/AC11-wholebar-ticketed.png` });
  });

  test("AC 11: a booking made after the dialog opened (409) → the list shows it, confirm disabled", async ({ page }) => {
    await openMonth(page, [{ kind: "overlapLate" }]);
    const dialog = await openWholeBarH(page);
    await expect(overlapRows(dialog)).toHaveCount(0);
    await feeInput(dialog).fill("5000");
    await depositInput(dialog).fill("3000");
    await dialog.getByRole("button", { name: "ยืนยันเหมาร้าน", exact: true }).click();
    await expect(alert(dialog, "มีการจองโต๊ะ 1 รายการในคืนนั้น")).toBeVisible();
    const p = overlapRow(dialog, "19:30 · คุณพี");
    await expect(p.getByRole("button")).toHaveText(["ยกเลิก", "ย้ายวัน"]);
    await expect(dialog.getByRole("button", { name: "ยืนยันเหมาร้าน (เหลือ 1 รายการ)" })).toBeDisabled();
    await expect(feeInput(dialog)).toHaveValue("5000");
    expect(await wholeBarConfirms(page, ID.h)).toHaveLength(1);
    await page.screenshot({ path: `${PROOF}/AC11-wholebar-overlap-late.png` });
  });

  test("AC 12: ปฏิเสธ in the whole-bar dialog → one decline, Toast, the row leaves", async ({ page }) => {
    await openMonth(page);
    const dialog = await openWholeBarH(page);
    await dialog.getByRole("button", { name: "ปฏิเสธ", exact: true }).click();
    const done = toast(page, "ปฏิเสธคำขอแล้ว · คุณเอช");
    await expect(done).toBeVisible();
    await expect(done).toContainText("แจ้งลูกค้าทางโทรศัพท์ / แชท");
    await expect(dialog).toHaveCount(0);
    await expect(row(page, "คุณเอช")).toHaveCount(0);
    expect(await declines(page, ID.h)).toHaveLength(1);
  });
});

test.describe("AC 13 — 390", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  async function expectSheet(page: Page, dialog: Locator) {
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    expect(box.width).toBeGreaterThanOrEqual(388);
    expect(Math.abs(box.y + box.height - 844)).toBeLessThanOrEqual(2);
    expect(await page.locator("main").evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true);
  }

  test("confirm request as a bottom sheet; main fits", async ({ page }) => {
    await openBookings(page);
    await card(page, "คุณดี").getByRole("button", { name: "ยืนยัน", exact: true }).click();
    const dialog = confirmDialog(page, "คุณดี", 6);
    await expect(dialog).toBeVisible();
    await expect(depositInput(dialog)).toHaveValue("600.00");
    await expectSheet(page, dialog);
    await page.screenshot({ path: `${PROOF}/AC13-confirm-request-390.png` });
  });

  test("whole-bar confirm as a bottom sheet; overlap buttons under their text; main fits", async ({ page }) => {
    await openBookings(page, [{ kind: "w5" }]);
    await rangeButton(page, "เดือนนี้").click();
    await card(page, "คุณเอช").getByRole("button", { name: "ยืนยันเหมาร้าน", exact: true }).click();
    const dialog = wholeBarDialog(page, "ส. 26 ธ.ค.");
    await expect(overlapRows(dialog)).toHaveCount(2);
    await expect(dialog.getByRole("button", { name: "ยืนยัน (เหลือ 2)" })).toBeDisabled();
    await expectSheet(page, dialog);
    const p = overlapRow(dialog, "19:30 · คุณพี");
    const text = await p.getByText("19:30 · คุณพี").boundingBox();
    const button = await p.getByRole("button", { name: "ยกเลิก" }).boundingBox();
    expect(text && button ? button.y >= text.y + text.height : false).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC13-wholebar-390.png` });
  });
});
