import { expect, test, type Page } from "@playwright/test";

// BRIEF-111 AC 1–11 — events list and editor on the MSW mocks (§6 fixtures). Clock: พฤ. 10 ธ.ค. 2569 18:00 Bangkok.
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

type EventsControl =
  | { kind: "listMode"; mode: "delay" | "error" | "empty" | "noDrafts" | null }
  | { kind: "refusePublish" }
  | { kind: "refuseUpdate" }
  | { kind: "uploadFail" };

const NOW = new Date("2026-12-10T11:00:00Z");
const PROOF = "../../.field-kit/proof";
const category = (n: number) => `e0000000-0000-4000-8000-00000000000${n}`;
const eventId = (n: number) => `e1000000-0000-4000-8000-00000000000${n}`;
const posterKeyOf = (n: number) => `events/${eventId(n)}/poster.jpg`;

const ACOUSTIC = "Acoustic Thursday — Fon & Pete";
const VINYL3 = "Vinyl Night vol.3";
const FOOTBALL = "ดูบอลคืนดึก";
const BIRTHDAY = "งานวันเกิดคุณจี (เหมาร้าน)";
const VINYL4 = "Vinyl Night vol.4";
const JAZZ = "Live jazz — Somchai Trio";
const HALLOWEEN = "Halloween Night";
const COMPANY = "งานเลี้ยงบริษัท (เหมาร้าน)";

const JPG = { name: "poster.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) };

async function asRole(page: Page, role: "staff") {
  await page.addInitScript((value) => sessionStorage.setItem("pos-mock-role", value), role);
}

async function visit(page: Page, path: string) {
  await page.clock.setFixedTime(NOW);
  await page.goto(path);
}

async function expectEventsMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { events?: unknown } }).__posMock?.events))
    .toBe("object");
}

async function control(page: Page, value: EventsControl) {
  await expectEventsMock(page);
  await page.evaluate(
    (arg) => (window as unknown as { __posMock: { events: { control: (v: unknown) => void } } }).__posMock.events.control(arg),
    value,
  );
}

async function writes(page: Page, method: string, path: RegExp): Promise<WriteEntry[]> {
  await expectEventsMock(page);
  const all = await page.evaluate(() =>
    (window as unknown as { __posMock: { events: { writes: () => WriteEntry[] } } }).__posMock.events.writes(),
  );
  return all.filter((entry) => entry.method === method && path.test(new URL(entry.url).pathname));
}

const posts = (page: Page) => writes(page, "POST", /\/api\/events$/);
const patches = (page: Page, n: number) => writes(page, "PATCH", new RegExp(`/api/events/${eventId(n)}$`));
const publishes = (page: Page) => writes(page, "POST", /\/api\/events\/[^/]+\/publish$/);

const rail = (page: Page) => page.getByRole("navigation", { name: "เมนูหลัก" });
const table = (page: Page) => page.getByRole("table", { name: "อีเวนต์" });
const row = (page: Page, title: string) => table(page).getByRole("row").filter({ hasText: title });
const chips = (page: Page) => page.getByRole("group", { name: "ตัวกรองอีเวนต์" });
const chip = (page: Page, label: RegExp) => chips(page).getByRole("button", { name: label });
const upcomingChip = (page: Page, count: number) => chip(page, new RegExp(`^กำลังจะมา \\+ จบล่าสุด\\s*${count}$`));
const draftChip = (page: Page, count: number) => chip(page, new RegExp(`^ร่าง\\s*${count}$`));
const endedChip = (page: Page, count: number) => chip(page, new RegExp(`^จบแล้ว\\s*${count}$`));
const editor = (page: Page) => page.getByRole("dialog", { name: /^(อีเวนต์ใหม่|แก้อีเวนต์)/ });

/** The list, loaded: asserted so a missing screen fails here, not on a later click. */
async function openList(page: Page) {
  await visit(page, "/pos/reservations/events");
  await expect(table(page)).toBeVisible();
}

/** Applies the controls on the floor, then opens the list from the rail (client navigation keeps the mock state). */
async function openListWith(page: Page, controls: EventsControl[]) {
  await visit(page, "/pos/tables");
  await expectEventsMock(page);
  for (const value of controls) await control(page, value);
  await rail(page).getByRole("link", { name: "การจอง" }).click();
  await expect(page).toHaveURL(/\/pos\/reservations$/);
  await page.getByRole("tablist", { name: "การจอง" }).getByRole("tab", { name: "อีเวนต์" }).click();
  await expect(page).toHaveURL(/\/events$/);
}

async function expectRows(page: Page, titles: string[]) {
  await expect(table(page).getByRole("row")).toHaveCount(titles.length + 1);
  for (const [index, title] of titles.entries()) {
    await expect(table(page).getByRole("row").nth(index + 1)).toContainText(title);
  }
}

async function openCreate(page: Page) {
  await page.getByRole("button", { name: "สร้างอีเวนต์" }).first().click();
  await expect(editor(page)).toBeVisible();
}

async function openEdit(page: Page, title: string) {
  await page.getByRole("button", { name: `แก้ไข ${title}`, exact: true }).click();
  await expect(page.getByRole("dialog", { name: `แก้อีเวนต์ · ${title}`, exact: true })).toBeVisible();
}

const kindRadio = (page: Page, name: RegExp) => editor(page).getByRole("radiogroup", { name: "ชนิดอีเวนต์" }).getByRole("radio", { name });
const titleInput = (page: Page) => editor(page).getByRole("textbox", { name: "ชื่ออีเวนต์", exact: true });
const performerInput = (page: Page) => editor(page).getByRole("textbox", { name: "นักดนตรี / DJ", exact: true });
const feeInput = (page: Page) => editor(page).getByRole("textbox", { name: "ค่านักดนตรี", exact: true });
const categoryTrigger = (page: Page) => editor(page).getByRole("button", { name: /หมวด \(แสดงบนหน้าเว็บ\)/ });
const segments = (page: Page, group: string) => editor(page).getByRole("group", { name: group, exact: true }).getByRole("spinbutton");
const saveDraft = (page: Page) => editor(page).getByRole("button", { name: "บันทึกร่าง", exact: true });
const publish = (page: Page) => editor(page).getByRole("button", { name: "เผยแพร่", exact: true });
const save = (page: Page) => editor(page).getByRole("button", { name: "บันทึก", exact: true });
const preview = (page: Page) => editor(page).getByRole("img", { name: "โปสเตอร์" });

/** DD MM YYYY or HH MM typed into the field's segments, starting at the first one. */
async function typeInto(page: Page, group: string, digits: string) {
  await segments(page, group).first().click();
  await page.keyboard.type(digits);
}

async function pickCategory(page: Page, name: string) {
  await categoryTrigger(page).click();
  await page.getByRole("option", { name, exact: true }).click();
}

async function fillWhen(page: Page, date: string, start: string, end: string) {
  await typeInto(page, "วันที่", date);
  await typeInto(page, "เวลาเริ่ม", start);
  await typeInto(page, "เวลาจบ", end);
}

async function fillChristmas(page: Page) {
  await pickCategory(page, "ดนตรีสด");
  await titleInput(page).fill("Christmas Blues");
  await fillWhen(page, "25122026", "2100", "0030");
  await performerInput(page).fill("Blue Note Duo");
  await feeInput(page).fill("3,000.00");
}

const CHRISTMAS_BODY = {
  kind: "open",
  categoryId: category(1),
  title: "Christmas Blues",
  posterKey: null,
  description: null,
  startsAt: "2026-12-25T21:00:00+07:00",
  endsAt: "2026-12-26T00:30:00+07:00",
  performer: "Blue Note Duo",
  performerFee: "3000.00",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

test.describe("AC 1 — nav and permission", () => {
  test("owner: rail การจอง between ชำระเงิน and เมนู, page title and one selected sub-tab", async ({ page }) => {
    await visit(page, "/pos/tables");
    const booking = rail(page).getByRole("link", { name: "การจอง" });
    await expect(booking).toBeVisible();
    await expect(booking.locator("svg.lucide-calendar-days")).toBeVisible();
    const hrefs = await rail(page).getByRole("link").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    expect(hrefs.slice(hrefs.indexOf("/pos/payment"), hrefs.indexOf("/pos/menu") + 1)).toEqual([
      "/pos/payment",
      "/pos/reservations",
      "/pos/menu",
    ]);

    await booking.click();
    await expect(page).toHaveURL(/\/pos\/reservations$/);
    const tabs = page.getByRole("tablist", { name: "การจอง" }).getByRole("tab");
    await expect(tabs).toHaveCount(3);
    await expect(tabs).toHaveText(["การจอง", "อีเวนต์", "ตรวจตั๋ว"]);
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    await tabs.nth(1).click();
    await expect(page.getByRole("heading", { level: 1, name: "อีเวนต์" })).toBeVisible();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(booking).toHaveAttribute("aria-current", "page");
  });

  test("/pos/reservations opens bookings", async ({ page }) => {
    await visit(page, "/pos/reservations");
    await expect(page.getByRole("heading", { level: 1, name: /^การจอง/ })).toBeVisible();
    await expect(page).toHaveURL(/\/pos\/reservations$/);
  });

  test("staff: no rail item, denied screen, no events request", async ({ page }) => {
    await asRole(page, "staff");
    const calls: string[] = [];
    page.on("request", (request) => {
      if (/\/api\/event/.test(request.url())) calls.push(request.url());
    });
    await visit(page, "/pos/tables");
    await expect(rail(page).getByRole("link", { name: "โต๊ะ" })).toBeVisible();
    await expect(rail(page).getByRole("link", { name: "การจอง" })).toBeVisible();
    await expect(rail(page).getByRole("link", { name: "การจอง" })).toHaveAttribute("href", "/pos/reservations");
    await visit(page, "/pos/reservations/events");
    await expect(page.getByText("บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้")).toBeVisible();
    expect(calls).toEqual([]);
    await page.screenshot({ path: `${PROOF}/AC1-events-denied.png` });
  });
});

test.describe("AC 2 — list states", () => {
  test("loaded rows", async ({ page }) => {
    await openList(page);
    await expect(table(page).getByRole("row")).toHaveCount(6);
    await page.screenshot({ path: `${PROOF}/AC2-events-list-1280.png` });
  });

  test("delayed → skeleton", async ({ page }) => {
    await openListWith(page, [{ kind: "listMode", mode: "delay" }]);
    await expect(page.getByLabel("กำลังโหลดอีเวนต์")).toBeVisible();
  });

  test("500 → error and retry", async ({ page }) => {
    await openListWith(page, [{ kind: "listMode", mode: "error" }]);
    const alert = page.getByRole("alert").filter({ hasText: "ลองอีกครั้ง" });
    await expect(alert).toBeVisible();
    await control(page, { kind: "listMode", mode: null });
    await alert.getByRole("button", { name: "ลองอีกครั้ง" }).click();
    await expect(row(page, ACOUSTIC)).toBeVisible();
  });

  test("none → empty state and สร้างอีเวนต์", async ({ page }) => {
    await openListWith(page, [{ kind: "listMode", mode: "empty" }]);
    await expect(page.getByText("ยังไม่มีอีเวนต์", { exact: true })).toBeVisible();
    await expect(
      page.getByText("สร้างอีเวนต์แรก — เลือกชนิด (ขายตั๋ว · เปิดปกติ) และหมวด · งานเหมาร้านขึ้นเองเมื่อยืนยันการจอง"),
    ).toBeVisible();
    await expect(table(page)).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC2-events-empty.png` });
    await page.getByRole("button", { name: "สร้างอีเวนต์" }).last().click();
    await expect(page.getByRole("dialog", { name: "อีเวนต์ใหม่", exact: true })).toBeVisible();
  });
});

test.describe("AC 3 — chips", () => {
  test("counts 5 · 1 · 3 and each chip's rows in order", async ({ page }) => {
    await openList(page);
    await expect(upcomingChip(page, 5)).toHaveAttribute("aria-pressed", "true");
    await expect(draftChip(page, 1)).toHaveAttribute("aria-pressed", "false");
    await expect(endedChip(page, 3)).toBeVisible();
    await expectRows(page, [ACOUSTIC, VINYL3, FOOTBALL, BIRTHDAY, JAZZ]);

    await draftChip(page, 1).click();
    await expect(draftChip(page, 1)).toHaveAttribute("aria-pressed", "true");
    await expectRows(page, [VINYL4]);

    await endedChip(page, 3).click();
    await expectRows(page, [COMPANY, JAZZ, HALLOWEEN]);
    await page.screenshot({ path: `${PROOF}/AC3-events-ended.png` });
  });

  test("a chip with no rows says so", async ({ page }) => {
    await openListWith(page, [{ kind: "listMode", mode: "noDrafts" }]);
    await draftChip(page, 0).click();
    await expect(page.getByText("ไม่มีอีเวนต์ในตัวกรองนี้")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC3-events-chip-empty.png` });
  });
});

test.describe("AC 4 — rows", () => {
  test("sub-line, status chip, kind and edit button per P-3", async ({ page }) => {
    await openList(page);
    const acoustic = row(page, ACOUSTIC);
    await expect(acoustic).toContainText("พฤ. 10 ธ.ค. 21:00");
    await expect(acoustic).toContainText("ค่านักดนตรี ฿2,500.00");
    await expect(acoustic).toContainText("ดนตรีสด");
    await expect(acoustic).toContainText("เปิดปกติ");
    await expect(acoustic).toContainText("เผยแพร่แล้ว");
    await expect(acoustic).not.toContainText("ไม่มีโปสเตอร์");
    await expect(acoustic.getByRole("button", { name: `แก้ไข ${ACOUSTIC}` })).toBeVisible();

    await expect(row(page, VINYL3)).toContainText("ขายตั๋ว");

    const football = row(page, FOOTBALL);
    await expect(football).toContainText("พ. 16 ธ.ค. 02:45");
    await expect(football).toContainText("ไม่มีโปสเตอร์ — ใช้สีหมวด");

    const birthday = row(page, BIRTHDAY);
    await expect(birthday).toContainText("มาจากการจองเหมาร้าน · แก้ที่การจอง");
    await expect(birthday).toContainText("—");
    await expect(birthday).toContainText("ส่วนตัว");
    await expect(birthday).toContainText("ยืนยันแล้ว");
    await expect(birthday.getByRole("button")).toHaveCount(0);

    const jazz = row(page, JAZZ);
    await expect(jazz).toContainText("จบแล้ว");
    await expect(jazz).toContainText("ค่านักดนตรี ฿3,000.00");
    await expect(jazz.getByRole("button")).toHaveCount(0);

    await draftChip(page, 1).click();
    const draft = row(page, VINYL4);
    await expect(draft).toContainText("ร่าง");
    await expect(draft.getByRole("button", { name: `แก้ไข ${VINYL4}` })).toBeVisible();

    await endedChip(page, 3).click();
    await expect(row(page, COMPANY)).toContainText("ยกเลิกแล้ว");
    await expect(row(page, COMPANY).getByRole("button")).toHaveCount(0);
    await expect(row(page, HALLOWEEN)).toContainText("อา. 29 พ.ย. 21:00");
    await expect(row(page, HALLOWEEN)).toContainText("ฮาโลวีน");
    await expect(row(page, HALLOWEEN).getByRole("button")).toHaveCount(0);
  });
});

test.describe("AC 5–6 — create", () => {
  test("a new form starts on เปิดปกติ, ไม่มีหมวด, no date; ส่วนตัว is disabled", async ({ page }) => {
    await openList(page);
    await openCreate(page);
    await expect(page.getByRole("dialog", { name: "อีเวนต์ใหม่", exact: true })).toBeVisible();
    await expect(kindRadio(page, /^เปิดปกติ/)).toBeChecked();
    await expect(kindRadio(page, /^ส่วนตัว/)).toBeDisabled();
    await expect(editor(page).getByText("มาจากการจองเหมาร้านเท่านั้น")).toBeVisible();
    await expect(categoryTrigger(page)).toContainText("ไม่มีหมวด");
    await expect(editor(page).getByText("นับเป็นค่าใช้จ่ายของวันงาน เมื่อเผยแพร่และไม่ยกเลิก")).toBeVisible();
    await expect(editor(page).getByText(/แนวตั้ง 4:5/)).toBeVisible();
    await kindRadio(page, /^ขายตั๋ว/).press("Space");
    await expect(page.getByRole("dialog", { name: "อีเวนต์ใหม่ · ขายตั๋ว", exact: true })).toBeVisible();
  });

  test("บันทึกร่าง → one POST with Idempotency-Key, Toast, ร่าง count +1", async ({ page }) => {
    await openList(page);
    await openCreate(page);
    await fillChristmas(page);
    await page.screenshot({ path: `${PROOF}/AC5-editor-filled.png` });
    await saveDraft(page).click();

    await expect(editor(page)).toHaveCount(0);
    await expect(page.getByText("บันทึกร่างแล้ว")).toBeVisible();
    await expect(draftChip(page, 2)).toBeVisible();
    const sent = await posts(page);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toEqual(CHRISTMAS_BODY);
    expect(sent[0]?.idempotencyKey).toMatch(UUID);
    expect(await publishes(page)).toHaveLength(0);
    await draftChip(page, 2).click();
    await expect(row(page, "Christmas Blues")).toContainText("ร่าง");
  });

  test("เผยแพร่ → POST then publish, Toast, row เผยแพร่แล้ว", async ({ page }) => {
    await openList(page);
    await openCreate(page);
    await fillChristmas(page);
    await publish(page).click();

    await expect(editor(page)).toHaveCount(0);
    await expect(page.getByText("เผยแพร่ Christmas Blues แล้ว")).toBeVisible();
    await expect(page.getByText("ขึ้นหน้าเว็บร้าน")).toBeVisible();
    await expect(row(page, "Christmas Blues")).toContainText("เผยแพร่แล้ว");
    await expect(upcomingChip(page, 6)).toBeVisible();
    expect(await posts(page)).toHaveLength(1);
    expect(await publishes(page)).toHaveLength(1);
    await page.screenshot({ path: `${PROOF}/AC6-published.png` });
  });
});

test.describe("AC 7 — validation", () => {
  const NAME = "ใส่ชื่ออีเวนต์";
  const END = "เวลาจบต้องหลังเวลาเริ่ม";
  const FEE = "จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง";

  test("three errors → inline and Alert, no request, on both buttons", async ({ page }) => {
    await openList(page);
    await openCreate(page);
    await fillWhen(page, "25122026", "2100", "2100");
    await feeInput(page).fill("abc");

    for (const button of [saveDraft(page), publish(page)]) {
      await button.click();
      const alert = editor(page).getByRole("alert").filter({ hasText: "ยังบันทึกไม่ได้" });
      await expect(alert).toContainText("ยังบันทึกไม่ได้ — แก้ 3 จุด");
      // Each message shows twice: under its field and in the Alert body.
      for (const message of [NAME, END, FEE]) await expect(editor(page).getByText(message)).toHaveCount(2);
    }
    expect(await posts(page)).toHaveLength(0);
    await page.screenshot({ path: `${PROOF}/AC7-editor-invalid.png` });
  });

  test("empty date and times are asked for (P-9)", async ({ page }) => {
    await openList(page);
    await openCreate(page);
    await titleInput(page).fill("No date");
    await saveDraft(page).click();
    await expect(editor(page).getByRole("alert").filter({ hasText: "ยังบันทึกไม่ได้ — แก้ 3 จุด" })).toBeVisible();
    for (const message of ["ใส่วันที่", "ใส่เวลาเริ่ม", "ใส่เวลาจบ"]) await expect(editor(page).getByText(message)).toHaveCount(2);
    expect(await posts(page)).toHaveLength(0);
  });
});

test.describe("AC 8 — whole-bar night", () => {
  const TITLE = "Vinyl Night vol.5";
  const conflict = (page: Page) => editor(page).getByRole("alert").filter({ hasText: "ขายตั๋ววันนี้ไม่ได้ — มีงานเหมาร้าน" });

  async function fillTicketed(page: Page, date: string) {
    await openCreate(page);
    await kindRadio(page, /^ขายตั๋ว/).press("Space");
    await titleInput(page).fill(TITLE);
    await fillWhen(page, date, "2100", "0030");
  }

  test("POST 409 → danger Alert, dialog and form kept", async ({ page }) => {
    await openList(page);
    await fillTicketed(page, "19122026");
    await saveDraft(page).click();
    await expect(conflict(page)).toContainText("คืนนั้นยืนยันเหมาร้านแล้ว · เลือกวันอื่น");
    await expect(titleInput(page)).toHaveValue(TITLE);
    await page.screenshot({ path: `${PROOF}/AC8-editor-conflict.png` });
    await publish(page).click();
    await expect(conflict(page)).toBeVisible();
    await expect.poll(async () => (await posts(page)).length).toBe(2);
    expect(await publishes(page)).toHaveLength(0);
    await editor(page).getByRole("button", { name: "ยกเลิก", exact: true }).click();
    await expect(draftChip(page, 1)).toBeVisible();
  });

  test("publish 409 after the POST → draft saved, dialog edits it, next save is a PATCH", async ({ page }) => {
    await openList(page);
    await control(page, { kind: "refusePublish" });
    await fillTicketed(page, "18122026");
    await publish(page).click();

    await expect(page.getByRole("dialog", { name: `แก้อีเวนต์ · ${TITLE}`, exact: true })).toBeVisible();
    await expect(conflict(page)).toBeVisible();
    await saveDraft(page).click();
    await expect(editor(page)).toHaveCount(0);
    await expect(page.getByText("บันทึกแล้ว", { exact: true })).toBeVisible();
    expect(await posts(page)).toHaveLength(1);
    expect(await writes(page, "PATCH", /\/api\/events\/[^/]+$/)).toHaveLength(1);
    await draftChip(page, 2).click();
    await expect(row(page, TITLE)).toContainText("ร่าง");
  });
});

test.describe("AC 9 — edit a draft", () => {
  async function openDraft(page: Page) {
    await openList(page);
    await draftChip(page, 1).click();
    await openEdit(page, VINYL4);
  }

  test("prefilled; บันทึกร่าง → one PATCH of the whole form", async ({ page }) => {
    await openDraft(page);
    await expect(kindRadio(page, /^ขายตั๋ว/)).toBeChecked();
    await expect(categoryTrigger(page)).toContainText("DJ");
    await expect(titleInput(page)).toHaveValue(VINYL4);
    await expect(segments(page, "วันที่")).toHaveText(["19", "12", "2026"]);
    await expect(segments(page, "เวลาเริ่ม")).toHaveText(["20", "00"]);
    await expect(segments(page, "เวลาจบ")).toHaveText(["01", "00"]);

    await titleInput(page).fill("Vinyl Night vol.4 (new)");
    await typeInto(page, "วันที่", "18122026");
    await saveDraft(page).click();

    await expect(editor(page)).toHaveCount(0);
    await expect(page.getByText("บันทึกแล้ว", { exact: true })).toBeVisible();
    const sent = await patches(page, 5);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toEqual({
      kind: "ticketed",
      categoryId: category(2),
      title: "Vinyl Night vol.4 (new)",
      posterKey: posterKeyOf(5),
      description: null,
      startsAt: "2026-12-18T20:00:00+07:00",
      endsAt: "2026-12-19T01:00:00+07:00",
      performer: null,
      performerFee: null,
      ticketPrice: null,
      earlyBirdPrice: null,
      earlyBirdUntil: null,
      capacity: null,
      maxPerOrder: 6,
      maxPerPhone: 10,
    });
    expect(await publishes(page)).toHaveLength(0);
    await expect(row(page, "Vinyl Night vol.4 (new)")).toBeVisible();
  });

  test("เผยแพร่ → PATCH then publish, Toast", async ({ page }) => {
    await openDraft(page);
    await typeInto(page, "วันที่", "18122026");
    await publish(page).click();
    await expect(editor(page)).toHaveCount(0);
    await expect(page.getByText(`เผยแพร่ ${VINYL4} แล้ว`)).toBeVisible();
    expect(await patches(page, 5)).toHaveLength(1);
    expect(await publishes(page)).toHaveLength(1);
    await expect(draftChip(page, 0)).toBeVisible();
  });
});

test.describe("AC 10 — edit a published event", () => {
  test("kind disabled, one บันทึก → one PATCH, Toast", async ({ page }) => {
    await openList(page);
    await openEdit(page, ACOUSTIC);
    for (const name of [/^ขายตั๋ว/, /^เปิดปกติ/, /^ส่วนตัว/]) await expect(kindRadio(page, name)).toBeDisabled();
    await expect(saveDraft(page)).toHaveCount(0);
    await expect(publish(page)).toHaveCount(0);
    await performerInput(page).fill("Fon & Pete Trio");
    await save(page).click();

    await expect(editor(page)).toHaveCount(0);
    await expect(page.getByText("บันทึกแล้ว", { exact: true })).toBeVisible();
    const sent = await patches(page, 1);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toMatchObject({ kind: "open", performer: "Fon & Pete Trio", performerFee: "2500.00" });
    expect(await publishes(page)).toHaveLength(0);
  });

  test("409 INVALID_STATE_TRANSITION → danger Toast, dialog closes, list refetched", async ({ page }) => {
    let listCalls = 0;
    page.on("request", (request) => {
      if (request.method() === "GET" && new URL(request.url()).pathname.endsWith("/api/events")) listCalls += 1;
    });
    await openList(page);
    await control(page, { kind: "refuseUpdate" });
    await openEdit(page, ACOUSTIC);
    const before = listCalls;
    await save(page).click();

    await expect(editor(page)).toHaveCount(0);
    await expect(page.getByText("แก้ไขหรือเผยแพร่อีเวนต์นี้ไม่ได้")).toBeVisible();
    await expect.poll(() => listCalls).toBeGreaterThan(before);
  });
});

test.describe("AC 11 — poster", () => {
  test("untouched keeps the stored key; ลบโปสเตอร์ sends null", async ({ page }) => {
    await openList(page);
    await openEdit(page, ACOUSTIC);
    await expect(preview(page)).toBeVisible();
    await expect(editor(page).getByRole("button", { name: "เปลี่ยนโปสเตอร์" })).toBeVisible();
    await save(page).click();
    await expect(editor(page)).toHaveCount(0);

    await openEdit(page, ACOUSTIC);
    await editor(page).getByRole("button", { name: "ลบโปสเตอร์" }).click();
    await expect(preview(page)).toHaveCount(0);
    await save(page).click();
    await expect(editor(page)).toHaveCount(0);

    const sent = await patches(page, 1);
    expect(sent.map((entry) => entry.body?.posterKey)).toEqual([posterKeyOf(1), null]);
    await expect(row(page, ACOUSTIC)).toContainText("ไม่มีโปสเตอร์ — ใช้สีหมวด");
  });

  test("a new upload sends its tmp/ key", async ({ page }) => {
    await openList(page);
    await openCreate(page);
    await expect(editor(page).getByRole("button", { name: "อัปโหลดโปสเตอร์" })).toBeVisible();
    await editor(page).getByLabel("เลือกไฟล์โปสเตอร์").setInputFiles(JPG);
    await expect(preview(page)).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC11-poster-preview.png` });
    await fillChristmas(page);
    await saveDraft(page).click();
    await expect(editor(page)).toHaveCount(0);

    expect(await writes(page, "POST", /\/api\/venue-profile\/image-upload-url$/)).toHaveLength(1);
    expect((await posts(page))[0]?.body?.posterKey).toMatch(/^tmp\/.+\.jpg$/);
  });

  test("upload fails → message, and the form still saves", async ({ page }) => {
    await openList(page);
    await control(page, { kind: "uploadFail" });
    await openCreate(page);
    await editor(page).getByLabel("เลือกไฟล์โปสเตอร์").setInputFiles(JPG);
    await expect(editor(page).getByText("อัปโหลดรูปไม่สำเร็จ")).toBeVisible();
    await expect(preview(page)).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC11-poster-failed.png` });
    await fillChristmas(page);
    await saveDraft(page).click();
    await expect(editor(page)).toHaveCount(0);
    expect((await posts(page))[0]?.body).toEqual(CHRISTMAS_BODY);
  });
});
