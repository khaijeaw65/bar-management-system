import { expect, test, type Locator, type Page } from "@playwright/test";

// BRIEF-111 AC 12–15 — event categories and the 1024 / 390 sizes on the MSW mocks. Clock: พฤ. 10 ธ.ค. 2569 18:00 Bangkok.
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

const NOW = new Date("2026-12-10T11:00:00Z");
const PROOF = "../../.field-kit/proof";
const category = (n: number) => `e0000000-0000-4000-8000-00000000000${n}`;
const VINYL4 = "Vinyl Night vol.4";

async function openList(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.goto("/pos/reservations/events");
  await expect(page.getByRole("button", { name: "จัดการหมวดอีเวนต์" })).toBeVisible();
}

async function writes(page: Page, method: string, path: RegExp): Promise<WriteEntry[]> {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { events?: unknown } }).__posMock?.events))
    .toBe("object");
  const all = await page.evaluate(() =>
    (window as unknown as { __posMock: { events: { writes: () => WriteEntry[] } } }).__posMock.events.writes(),
  );
  return all.filter((entry) => entry.method === method && path.test(new URL(entry.url).pathname));
}

const categoryPosts = (page: Page) => writes(page, "POST", /\/api\/event-categories$/);
const categoryPatches = async (page: Page) =>
  (await writes(page, "PATCH", /\/api\/event-categories\/[^/]+$/)).map((entry) => ({
    id: new URL(entry.url).pathname.split("/").at(-1),
    body: entry.body,
  }));

const dialog = (page: Page) => page.getByRole("dialog", { name: "จัดการหมวดอีเวนต์" });
const rows = (page: Page) => dialog(page).getByRole("row");
const categoryRow = (page: Page, name: string) => dialog(page).getByRole("row", { name, exact: true });
const newName = (page: Page) => dialog(page).getByRole("textbox", { name: "หมวดใหม่", exact: true });
const add = (page: Page) => dialog(page).getByRole("button", { name: "เพิ่ม", exact: true });
const activeSwitch = (page: Page, name: string) => categoryRow(page, name).getByRole("switch", { name: `ใช้งาน ${name}` });
/** Clicks the visible track, as a person does: focusing the hidden input from a script makes the grid take focus back. */
const toggle = (row: Locator) => row.locator('[data-slot="switch-control"]').click();
const editor = (page: Page) => page.getByRole("dialog", { name: /^(อีเวนต์ใหม่|แก้อีเวนต์)/ });
const categoryTrigger = (page: Page) => editor(page).getByRole("button", { name: /หมวด \(แสดงบนหน้าเว็บ\)/ });

async function openCategories(page: Page) {
  await page.getByRole("button", { name: "จัดการหมวดอีเวนต์" }).click();
  await expect(rows(page)).toHaveCount(5);
}

async function closeCategories(page: Page) {
  await dialog(page).getByRole("button", { name: "ปิด", exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
}

async function categoryOptions(page: Page, expected: string[]) {
  await categoryTrigger(page).click();
  await expect(page.getByRole("option")).toHaveText(expected);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("option")).toHaveCount(0);
}

async function openCreate(page: Page) {
  await page.getByRole("button", { name: "สร้างอีเวนต์" }).first().click();
  await expect(editor(page)).toBeVisible();
}

async function noHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

/** At 390 the shared POS top bar is wider than the phone (outside this brief): check the screen's own content fits. */
async function contentFits(page: Page) {
  expect(await page.locator("main").evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true);
}

test.describe("AC 12 — categories dialog", () => {
  test("from the list toolbar: rows, controls, hints, ปิด only", async ({ page }) => {
    await openList(page);
    await openCategories(page);
    await expect(rows(page)).toHaveText([/ดนตรีสด/, /DJ/, /ธีมไนท์/, /ดูบอล/, /ฮาโลวีน/]);
    const music = categoryRow(page, "ดนตรีสด");
    await expect(music).toContainText("2 อีเวนต์");
    await expect(music.getByText("ใช้งาน", { exact: true })).toBeVisible();
    await expect(music.getByRole("button", { name: "เปลี่ยนชื่อ ดนตรีสด" })).toBeVisible();
    await expect(music.getByRole("button", { name: "ลากเพื่อย้าย ดนตรีสด" })).toBeVisible();
    await expect(music.getByRole("button", { name: "ย้าย ดนตรีสด ขึ้น" })).toBeDisabled();
    await expect(music.getByRole("button", { name: "ย้าย ดนตรีสด ลง" })).toBeEnabled();
    await expect(activeSwitch(page, "ดนตรีสด")).toBeChecked();
    await expect(categoryRow(page, "ธีมไนท์")).toContainText("0 อีเวนต์");
    await expect(categoryRow(page, "ฮาโลวีน").getByText("ปิดใช้", { exact: true })).toBeVisible();
    await expect(activeSwitch(page, "ฮาโลวีน")).not.toBeChecked();
    await expect(
      dialog(page).getByText("หมวดเป็นป้ายบนหน้าเว็บเท่านั้น · ตั๋วและงานส่วนตัวขึ้นกับชนิดอีเวนต์ (ขายตั๋ว · เปิดปกติ · ส่วนตัว) ซึ่งแก้ไม่ได้"),
    ).toBeVisible();
    await expect(dialog(page).getByText("ลากเพื่อเรียง · ปิดใช้แล้ว อีเวนต์เดิมยังแสดงหมวดเดิม แต่เลือกให้อีเวนต์ใหม่ไม่ได้")).toBeVisible();
    await expect(dialog(page).getByRole("button", { name: "บันทึก" })).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC12-categories-1280.png` });
    await closeCategories(page);
  });

  test("from the link beside หมวด in the editor", async ({ page }) => {
    await openList(page);
    await openCreate(page);
    await editor(page).getByRole("button", { name: "จัดการหมวดอีเวนต์" }).click();
    await expect(rows(page)).toHaveCount(5);
    await closeCategories(page);
    await expect(editor(page)).toBeVisible();
  });
});

test.describe("AC 13 — category actions", () => {
  test("เพิ่ม, empty name, name taken", async ({ page }) => {
    await openList(page);
    await openCategories(page);

    await add(page).click();
    await expect(dialog(page).getByText("กรุณากรอกชื่อหมวด")).toBeVisible();
    expect(await categoryPosts(page)).toHaveLength(0);

    await newName(page).fill("Karaoke night");
    await add(page).click();
    await expect(categoryRow(page, "Karaoke night")).toBeVisible();
    await expect(newName(page)).toHaveValue("");
    expect((await categoryPosts(page)).map((entry) => entry.body)).toEqual([{ name: "Karaoke night" }]);

    await newName(page).fill("DJ");
    await add(page).click();
    await expect(dialog(page).getByText("มีหมวดชื่อนี้แล้ว")).toBeVisible();
    await expect(newName(page)).toHaveValue("DJ");
    await page.screenshot({ path: `${PROOF}/AC13-categories-name-taken.png` });
    await closeCategories(page);

    await openCreate(page);
    await categoryOptions(page, ["ไม่มีหมวด", "ดนตรีสด", "DJ", "ธีมไนท์", "ดูบอล", "Karaoke night"]);
  });

  test("rename; the same name sends nothing", async ({ page }) => {
    await openList(page);
    await openCategories(page);
    await dialog(page).getByRole("button", { name: "เปลี่ยนชื่อ ธีมไนท์" }).click();
    await dialog(page).getByRole("textbox", { name: "ชื่อหมวด ธีมไนท์" }).press("Enter");
    await expect(dialog(page).getByRole("button", { name: "เปลี่ยนชื่อ ธีมไนท์" })).toBeVisible();
    expect(await categoryPatches(page)).toEqual([]);

    await dialog(page).getByRole("button", { name: "เปลี่ยนชื่อ ธีมไนท์" }).click();
    const input = dialog(page).getByRole("textbox", { name: "ชื่อหมวด ธีมไนท์" });
    await input.fill("DJ");
    await input.press("Enter");
    await expect(dialog(page).getByText("มีหมวดชื่อนี้แล้ว")).toBeVisible();
    await input.fill("ธีมคืนศุกร์");
    await input.press("Enter");
    await expect(categoryRow(page, "ธีมคืนศุกร์")).toBeVisible();
    expect(await categoryPatches(page)).toEqual([
      { id: category(3), body: { name: "DJ" } },
      { id: category(3), body: { name: "ธีมคืนศุกร์" } },
    ]);
  });

  test("switch ฮาโลวีน on, then off; a reactivation clash toasts", async ({ page }) => {
    await openList(page);
    await openCategories(page);
    const halloween = categoryRow(page, "ฮาโลวีน");
    await toggle(halloween);
    await expect(halloween.getByText("ใช้งาน", { exact: true })).toBeVisible();
    await toggle(halloween);
    await expect(halloween.getByText("ปิดใช้", { exact: true })).toBeVisible();
    expect(await categoryPatches(page)).toEqual([
      { id: category(5), body: { isActive: true } },
      { id: category(5), body: { isActive: false } },
    ]);

    // A new active category takes the name, so switching the old one back on is refused (P-10).
    await newName(page).fill("ฮาโลวีน");
    await add(page).click();
    await expect(rows(page)).toHaveCount(6);
    await toggle(rows(page).filter({ hasText: "ปิดใช้" }));
    await expect(page.getByText("มีหมวดชื่อนี้แล้ว")).toBeVisible();
    await expect(rows(page).filter({ hasText: "ปิดใช้" })).toHaveCount(1);
  });

  test("move DJ up → PATCH sortOrder for both rows, editor list follows", async ({ page }) => {
    await openList(page);
    await openCategories(page);
    await dialog(page).getByRole("button", { name: "ย้าย DJ ขึ้น" }).click();
    await expect(rows(page)).toHaveText([/DJ/, /ดนตรีสด/, /ธีมไนท์/, /ดูบอล/, /ฮาโลวีน/]);
    await expect.poll(async () => (await categoryPatches(page)).length).toBe(2);
    expect(await categoryPatches(page)).toEqual([
      { id: category(2), body: { sortOrder: 0 } },
      { id: category(1), body: { sortOrder: 1 } },
    ]);
    await closeCategories(page);

    await openCreate(page);
    await categoryOptions(page, ["ไม่มีหมวด", "DJ", "ดนตรีสด", "ธีมไนท์", "ดูบอล"]);
  });
});

test.describe("AC 14 — หมวด in the editor", () => {
  test("active categories in order plus ไม่มีหมวด", async ({ page }) => {
    await openList(page);
    await openCreate(page);
    await categoryOptions(page, ["ไม่มีหมวด", "ดนตรีสด", "DJ", "ธีมไนท์", "ดูบอล"]);
  });

  test("an event's deactivated category stays selected, marked ปิดใช้", async ({ page }) => {
    await openList(page);
    await openCategories(page);
    await toggle(categoryRow(page, "DJ"));
    await expect(categoryRow(page, "DJ").getByText("ปิดใช้", { exact: true })).toBeVisible();
    await closeCategories(page);

    await page.getByRole("group", { name: "ตัวกรองอีเวนต์" }).getByRole("button", { name: /^ร่าง/ }).click();
    await page.getByRole("button", { name: `แก้ไข ${VINYL4}`, exact: true }).click();
    await expect(categoryTrigger(page)).toContainText("DJ (ปิดใช้)");
    await categoryOptions(page, ["ไม่มีหมวด", "ดนตรีสด", "DJ (ปิดใช้)", "ธีมไนท์", "ดูบอล"]);
    await page.screenshot({ path: `${PROOF}/AC14-editor-inactive-category.png` });

    await editor(page).getByRole("group", { name: "วันที่", exact: true }).getByRole("spinbutton").first().click();
    await page.keyboard.type("18122026");
    await editor(page).getByRole("button", { name: "บันทึกร่าง", exact: true }).click();
    await expect(editor(page)).toHaveCount(0);
    const [patch] = await writes(page, "PATCH", /\/api\/events\/[^/]+$/);
    expect(patch?.body).toMatchObject({ categoryId: category(2) });
  });
});

test.describe("AC 15 — sizes", () => {
  const box = async (page: Page, name: "categories" | "editor") => {
    const found = await (name === "categories" ? dialog(page) : editor(page)).boundingBox();
    if (!found) throw new Error(`${name} dialog has no box`);
    return found;
  };

  test("1024 × 768: table, categories and editor fit", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await openList(page);
    await expect(page.getByRole("table", { name: "อีเวนต์" })).toBeVisible();
    await noHorizontalScroll(page);
    await contentFits(page);
    await page.screenshot({ path: `${PROOF}/AC15-events-list-1024.png` });

    await openCategories(page);
    await noHorizontalScroll(page);
    await page.screenshot({ path: `${PROOF}/AC15-categories-1024.png` });
    await closeCategories(page);

    await openCreate(page);
    await noHorizontalScroll(page);
    await page.screenshot({ path: `${PROOF}/AC15-editor-1024.png` });
  });

  test.describe("390", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("cards, bottom-sheet categories, full-screen editor", async ({ page }) => {
      await openList(page);
      const list = page.getByRole("list", { name: "อีเวนต์" });
      await expect(list.getByRole("listitem")).toHaveCount(5);
      await expect(page.getByRole("table", { name: "อีเวนต์" })).toHaveCount(0);
      await contentFits(page);
      await page.screenshot({ path: `${PROOF}/AC15-events-list-390.png` });

      await openCategories(page);
      await expect.poll(async () => Math.round((await box(page, "categories")).y + (await box(page, "categories")).height)).toBeGreaterThanOrEqual(842);
      const sheet = await box(page, "categories");
      expect(sheet.width).toBeGreaterThanOrEqual(388);
      expect(sheet.y).toBeGreaterThan(0);
      await page.screenshot({ path: `${PROOF}/AC15-categories-390.png` });
      await closeCategories(page);

      await openCreate(page);
      await expect.poll(async () => Math.round((await box(page, "editor")).height)).toBeGreaterThanOrEqual(840);
      expect((await box(page, "editor")).width).toBeGreaterThanOrEqual(388);
      await page.screenshot({ path: `${PROOF}/AC15-editor-390.png` });
    });
  });
});
