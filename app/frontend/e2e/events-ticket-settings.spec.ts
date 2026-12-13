import { expect, test, type Page } from "@playwright/test";

// BRIEF-145 AC 1–8 — the ขายตั๋ว section of the event editor on the MSW mocks (§6 fixtures). Clock: พฤ. 10 ธ.ค. 2569 18:00 Bangkok.
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

const NOW = new Date("2026-12-10T11:00:00Z");
const PROOF = "../../.field-kit/proof";
const eventId = (n: number) => `e1000000-0000-4000-8000-00000000000${n}`;

const VINYL3 = "Vinyl Night vol.3";
const VINYL4 = "Vinyl Night vol.4";

const NOT_STARTED = "ยังไม่เริ่มขาย · บันทึกพร้อมอีเวนต์ · หลังเริ่มขาย ราคาที่แก้ใช้กับการซื้อใหม่เท่านั้น";
const STARTED = "เริ่มขายแล้ว: ขายแล้ว 68 · ถือที่อยู่ 4 · ราคาที่แก้ใช้กับการซื้อใหม่เท่านั้น";
const SEATS_REFUSED = "ต้องไม่น้อยกว่า 72 (ขายแล้ว 68 + ถือที่อยู่ 4)";
const SALE_KEYS = ["ticketPrice", "earlyBirdPrice", "earlyBirdUntil", "capacity", "maxPerOrder", "maxPerPhone"];

async function visit(page: Page, path: string) {
  await page.clock.setFixedTime(NOW);
  await page.goto(path);
}

async function expectEventsMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { events?: unknown } }).__posMock?.events))
    .toBe("object");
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

const table = (page: Page) => page.getByRole("table", { name: "อีเวนต์" });
const row = (page: Page, title: string) => table(page).getByRole("row").filter({ hasText: title });
const draftChip = (page: Page) => page.getByRole("group", { name: "ตัวกรองอีเวนต์" }).getByRole("button", { name: /^ร่าง\s*\d+$/ });
const editor = (page: Page) => page.getByRole("dialog", { name: /^(อีเวนต์ใหม่|แก้อีเวนต์)/ });
const section = (page: Page) => editor(page).getByRole("region", { name: "ขายตั๋ว", exact: true });
const kindRadio = (page: Page, name: RegExp) => editor(page).getByRole("radiogroup", { name: "ชนิดอีเวนต์" }).getByRole("radio", { name });
const textbox = (page: Page, name: string) => editor(page).getByRole("textbox", { name, exact: true });
const segments = (page: Page, group: string) => editor(page).getByRole("group", { name: group, exact: true }).getByRole("spinbutton");
const saveDraft = (page: Page) => editor(page).getByRole("button", { name: "บันทึกร่าง", exact: true });
const save = (page: Page) => editor(page).getByRole("button", { name: "บันทึก", exact: true });

async function openList(page: Page) {
  await visit(page, "/pos/reservations/events");
  await expect(table(page)).toBeVisible();
}

async function openCreate(page: Page) {
  await page.getByRole("button", { name: "สร้างอีเวนต์" }).first().click();
  await expect(editor(page)).toBeVisible();
}

async function openEdit(page: Page, title: string) {
  await page.getByRole("button", { name: `แก้ไข ${title}`, exact: true }).click();
  await expect(page.getByRole("dialog", { name: `แก้อีเวนต์ · ${title}`, exact: true })).toBeVisible();
}

/** DD MM YYYY or HH MM typed into the field's segments, starting at the first one. */
async function typeInto(page: Page, group: string, digits: string) {
  await segments(page, group).first().click();
  await page.keyboard.type(digits);
}

async function fillEvent(page: Page, title: string, date: string, start: string, end: string) {
  await textbox(page, "ชื่ออีเวนต์").fill(title);
  await typeInto(page, "วันที่", date);
  await typeInto(page, "เวลาเริ่ม", start);
  await typeInto(page, "เวลาจบ", end);
}

const pickTicketed = (page: Page) => kindRadio(page, /^ขายตั๋ว/).press("Space");

test.describe("AC 1 — the section follows the kind", () => {
  test("ขายตั๋ว shows the six fields, default caps and the not-started hint; เปิดปกติ hides them", async ({ page }) => {
    await openList(page);
    await openCreate(page);
    await expect(section(page)).toHaveCount(0);

    await pickTicketed(page);
    await expect(section(page)).toBeVisible();
    for (const label of ["ราคา", "ราคา early bird", "จำนวนที่นั่ง"]) await expect(textbox(page, label)).toHaveValue("");
    await expect(segments(page, "early bird ถึง")).toHaveCount(3);
    await expect(textbox(page, "สูงสุดต่อครั้ง")).toHaveValue("6");
    await expect(textbox(page, "สูงสุดต่อเบอร์")).toHaveValue("10");
    await expect(section(page).getByText(NOT_STARTED, { exact: true })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC1-editor-ticketed.png` });

    await kindRadio(page, /^เปิดปกติ/).press("Space");
    await expect(section(page)).toHaveCount(0);
  });
});

test.describe("AC 2–3 — save body", () => {
  test("a ticketed event sends the six sale keys (early bird runs through the picked day)", async ({ page }) => {
    await openList(page);
    await openCreate(page);
    await pickTicketed(page);
    await fillEvent(page, "Vinyl Night vol.5", "18122026", "2000", "0100");
    await textbox(page, "ราคา").fill("300.00");
    await textbox(page, "ราคา early bird").fill("250.00");
    await typeInto(page, "early bird ถึง", "14122026");
    await textbox(page, "จำนวนที่นั่ง").fill("80");
    await textbox(page, "สูงสุดต่อครั้ง").fill("6");
    await textbox(page, "สูงสุดต่อเบอร์").fill("10");
    await saveDraft(page).click();

    await expect(editor(page)).toHaveCount(0);
    const sent = await posts(page);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toMatchObject({
      kind: "ticketed",
      title: "Vinyl Night vol.5",
      ticketPrice: "300.00",
      earlyBirdPrice: "250.00",
      earlyBirdUntil: "2026-12-15T00:00:00+07:00",
      capacity: 80,
      maxPerOrder: 6,
      maxPerPhone: 10,
    });
  });

  test("an open event sends none of the sale keys", async ({ page }) => {
    await openList(page);
    await openCreate(page);
    await fillEvent(page, "Open night", "25122026", "2100", "0030");
    await saveDraft(page).click();

    await expect(editor(page)).toHaveCount(0);
    const sent = await posts(page);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toMatchObject({ kind: "open", title: "Open night" });
    for (const key of SALE_KEYS) expect(sent[0]?.body).not.toHaveProperty(key);
  });
});

test.describe("AC 4–5 — an event already on sale", () => {
  test("filled from the event, started hint, early bird date read back with จบแล้ว", async ({ page }) => {
    await openList(page);
    await openEdit(page, VINYL3);
    await expect(textbox(page, "ราคา")).toHaveValue("300.00");
    await expect(textbox(page, "ราคา early bird")).toHaveValue("250.00");
    await expect(segments(page, "early bird ถึง")).toHaveText(["05", "12", "2026"]);
    await expect(section(page).getByText("จบแล้ว", { exact: true })).toBeVisible();
    await expect(textbox(page, "จำนวนที่นั่ง")).toHaveValue("80");
    await expect(textbox(page, "สูงสุดต่อครั้ง")).toHaveValue("6");
    await expect(textbox(page, "สูงสุดต่อเบอร์")).toHaveValue("10");
    await expect(section(page).getByText(STARTED, { exact: true })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC4-editor-on-sale.png` });
  });

  test("seats below sold + held → the API's message under จำนวนที่นั่ง, dialog open, no Alert or Toast", async ({ page }) => {
    await openList(page);
    await openEdit(page, VINYL3);
    await textbox(page, "จำนวนที่นั่ง").fill("60");
    await save(page).click();

    await expect.poll(async () => (await patches(page, 2)).length).toBe(1);
    expect((await patches(page, 2))[0]?.body).toMatchObject({ capacity: 60 });
    await expect(section(page).getByText(SEATS_REFUSED, { exact: true })).toBeVisible();
    await expect(editor(page)).toBeVisible();
    await expect(editor(page).getByRole("alert")).toHaveCount(0);
    await expect(page.getByText("บันทึกแล้ว", { exact: true })).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC5-editor-seats-refused.png` });
  });
});

test.describe("AC 6 — checked before sending", () => {
  test("bad price, early bird price without a date, 0 seats, empty cap → inline and in the Alert, no request", async ({ page }) => {
    await openList(page);
    await openCreate(page);
    await pickTicketed(page);
    await textbox(page, "ราคา").fill("abc");
    await textbox(page, "ราคา early bird").fill("250.00");
    await textbox(page, "จำนวนที่นั่ง").fill("0");
    await textbox(page, "สูงสุดต่อครั้ง").fill("");
    await saveDraft(page).click();

    await expect(editor(page).getByRole("alert").filter({ hasText: "ยังบันทึกไม่ได้" })).toBeVisible();
    const messages = [
      "จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง",
      "ใส่ราคา early bird และวันสิ้นสุดให้ครบ",
      "จำนวนที่นั่งต้องเป็น 1–10000",
      "ใส่ได้ 1–50 ใบ",
    ];
    // Each message shows twice: under its field and in the Alert body.
    for (const message of messages) await expect(editor(page).getByText(message)).toHaveCount(2);
    expect(await posts(page)).toHaveLength(0);
  });
});

test.describe("AC 7 — list sub-line", () => {
  test("a ticketed event with price and seats shows its ticket part; one without a price does not", async ({ page }) => {
    await openList(page);
    await expect(row(page, VINYL3)).toContainText("ตั๋ว ฿300.00 · ขายแล้ว 68 / 80");
    await page.screenshot({ path: `${PROOF}/AC7-events-list-ticketed.png` });

    await draftChip(page).click();
    await expect(row(page, VINYL4)).toBeVisible();
    await expect(row(page, VINYL4)).not.toContainText("ตั๋ว ฿");
    await expect(row(page, VINYL4)).not.toContainText("ขายแล้ว");
  });
});

test.describe("AC 8 — widths", () => {
  // The editor itself, not the document: the shared POS header sets the document width at 390 (FE-52).
  const fits = (page: Page) => editor(page).evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth);
  const top = async (page: Page, label: string) => (await textbox(page, label).boundingBox())?.y;

  test("1024: two columns, no horizontal scroll", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 1180 });
    await openList(page);
    await openEdit(page, VINYL3);
    await expect(section(page)).toBeVisible();
    expect(await top(page, "ราคา early bird")).toBe(await top(page, "ราคา"));
    expect(await fits(page)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC8-editor-ticketed-1024.png` });
  });

  test("390: one column in the full-screen editor, no horizontal scroll", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // The phone list is cards, not the table: go straight to the row's edit button.
    await visit(page, "/pos/reservations/events");
    await openEdit(page, VINYL3);
    await expect(section(page)).toBeVisible();
    await section(page).scrollIntoViewIfNeeded();
    expect(await top(page, "ราคา early bird")).toBeGreaterThan((await top(page, "ราคา")) ?? Infinity);
    expect(await fits(page)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC8-editor-ticketed-390.png` });
  });
});
