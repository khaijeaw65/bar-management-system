import { expect, test, type Page } from "@playwright/test";

// BRIEF-108 AC 3–5, 11 — the stock sub-tabs and the ยังมีของ list on the MSW mocks (P-10). Mock state lives in the page:
// a test opens /pos/stock, sets its controls, then reaches the screen through the tabs (client navigation keeps it).
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
}

type Control =
  | { kind: "overridesMode"; mode: "delay" | "empty" | "error" | null }
  | { kind: "failCheckOnce"; value: "network" }
  | { kind: "checkMissing" };

const PROOF = "../../.field-kit/proof";
const SUB_TABS = ["ของหาย", "ยังมีของ (2)", "นับสต็อก", "ประวัติ"];

const bangkokDay = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });
/** "d MMM" of now − hours, Bangkok (P-4). */
const dayOf = (hours: number) => bangkokDay.format(new Date(Date.now() - hours * 3600_000));

async function expectStockMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { stock?: unknown } }).__posMock?.stock))
    .toBe("object");
}

async function control(page: Page, value: Control) {
  await expectStockMock(page);
  await page.evaluate(
    (arg) => (window as unknown as { __posMock: { stock: { control: (v: unknown) => void } } }).__posMock.stock.control(arg),
    value,
  );
}

async function checkWrites(page: Page): Promise<WriteEntry[]> {
  await expectStockMock(page);
  const all = await page.evaluate(() =>
    (window as unknown as { __posMock: { stock: { writes: () => WriteEntry[] } } }).__posMock.stock.writes(),
  );
  return all.filter((entry) => entry.method === "POST" && /\/api\/inventory\/overrides\/[^/]+\/check$/.test(new URL(entry.url).pathname));
}

const tabs = (page: Page) => page.getByRole("tablist", { name: "สต็อก", exact: true });
const subTabs = (page: Page) => page.getByRole("tablist", { name: "นับสต็อก / ของหาย" });
const overrides = (page: Page) => page.getByRole("table", { name: "ยังมีของ" });
const overrideRow = (page: Page, name: string) =>
  overrides(page).getByRole("row").filter({ has: page.getByRole("rowheader", { name, exact: true }) });
const toast = (page: Page, title: string) => page.getByRole("alertdialog", { name: title, exact: true });

/** /pos/stock → controls → นับสต็อก / ของหาย → the named sub-tab. */
async function subTab(page: Page, name: RegExp | string, controls: Control[] = []) {
  await page.goto("/pos/stock");
  await expect(tabs(page)).toBeVisible();
  for (const value of controls) await control(page, value);
  await tabs(page).getByRole("tab", { name: "นับสต็อก / ของหาย" }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/loss/);
  await subTabs(page).getByRole("tab", typeof name === "string" ? { name, exact: true } : { name }).click();
}

test("AC 3: four sub-tabs on every stock count route, the current one selected", async ({ page }) => {
  await page.goto("/pos/stock");
  await tabs(page).getByRole("tab", { name: "นับสต็อก / ของหาย" }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/loss$/);
  await expect(subTabs(page).getByRole("tab")).toHaveText(SUB_TABS);
  await expect(subTabs(page).getByRole("tab", { name: "ของหาย", exact: true })).toHaveAttribute("aria-selected", "true");

  const routes: Array<[RegExp | string, RegExp]> = [
    [/^ยังมีของ/, /\/pos\/stock\/overrides$/],
    ["นับสต็อก", /\/pos\/stock\/count$/],
    ["ประวัติ", /\/pos\/stock\/history$/],
    ["ของหาย", /\/pos\/stock\/loss$/],
  ];
  for (const [name, url] of routes) {
    const tab = subTabs(page).getByRole("tab", typeof name === "string" ? { name, exact: true } : { name });
    await tab.click();
    await expect(page).toHaveURL(url);
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(subTabs(page).getByRole("tab")).toHaveText(SUB_TABS);
    await expect(tabs(page).getByRole("tab", { name: "นับสต็อก / ของหาย" })).toHaveAttribute("aria-selected", "true");
  }
  await page.screenshot({ path: `${PROOF}/AC3-subtabs.png` });
});

test("AC 3: the tabs stay while a page loads", async ({ page }) => {
  await subTab(page, /^ยังมีของ/, [{ kind: "overridesMode", mode: "delay" }]);
  await expect(page.locator('[aria-busy="true"]')).toBeVisible();
  await expect(tabs(page)).toBeVisible();
  await expect(subTabs(page).getByRole("tab")).toHaveText(["ของหาย", "ยังมีของ", "นับสต็อก", "ประวัติ"]);
});

for (const path of ["/pos/stock/overrides", "/pos/stock/count", "/pos/stock/history"]) {
  test(`AC 3: staff on ${path} gets the shared denied screen`, async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("pos-mock-role", "staff"));
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "ไม่มีสิทธิ์" })).toBeVisible();
    await expect(subTabs(page)).toHaveCount(0);
  });
}

test("AC 4: claim rows from the mock values, newest first (P-4, P-10)", async ({ page }) => {
  await subTab(page, /^ยังมีของ/);
  await expect(page).toHaveURL(/\/pos\/stock\/overrides$/);
  await expect(
    page.getByText(
      "พนักงานกด ยังมีของ ตอนระบบปิดขายเพราะยอดเป็น 0 · ระบบตามดูจากการเปิดของใหม่หรือการนับครั้งถัดไป · ไม่ตรง = รวมใน ของหาย",
    ),
  ).toBeVisible();
  await expect(overrides(page).getByRole("rowheader")).toHaveText(["Gin", "Jameson", "ปีกไก่"]);

  const gin = overrideRow(page, "Gin");
  for (const text of ["Beam", dayOf(5), "0 ขวด → อีก 0 ขวด + 300 ml", "รอตรวจ", "รอเปิดของใหม่ หรือนับครั้งถัดไป"]) {
    await expect(gin).toContainText(text);
  }
  await expect(gin).toContainText(new RegExp(`${dayOf(5)} \\d{2}:\\d{2}`));
  await expect(gin.getByRole("button", { name: "ตรวจแล้ว" })).toBeVisible();

  const jameson = overrideRow(page, "Jameson");
  for (const text of ["ต้น", "0 ขวด → อีก 0 ขวด + 100 ml", "ไม่ตรง", `เปิดของใหม่ ${dayOf(20)} · ขาด 30 ml · ฿45.00 (รวมในของหาย)`]) {
    await expect(jameson).toContainText(text);
  }
  await expect(jameson.getByRole("button", { name: "ตรวจแล้ว" })).toBeVisible();

  const wings = overrideRow(page, "ปีกไก่");
  for (const text of ["0 ชิ้น → อีก 6 ชิ้น", "ตรงแล้ว", `นับสต็อก ${dayOf(48)}`, `ตรวจแล้ว · Beam ${dayOf(47)}`]) {
    await expect(wings).toContainText(text);
  }
  await expect(wings.getByRole("button", { name: "ตรวจแล้ว" })).toHaveCount(0);
  await expect(subTabs(page).getByRole("tab", { name: /^ยังมีของ/ })).toHaveText("ยังมีของ (2)");
  await page.screenshot({ path: `${PROOF}/AC4-overrides-loaded.png` });
});

test("AC 4: loading skeleton, empty copy, error + retry", async ({ page }) => {
  await subTab(page, /^ยังมีของ/, [{ kind: "overridesMode", mode: "delay" }]);
  await expect(page.locator('[aria-busy="true"]')).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC4-overrides-loading.png` });
  await expect(overrides(page)).toBeVisible();

  await subTab(page, /^ยังมีของ/, [{ kind: "overridesMode", mode: "empty" }]);
  await expect(page.getByText("ไม่มีรายการ ยังมีของ")).toBeVisible();
  await expect(page.getByText("ยังไม่มีใครกด ยังมีของ — ยอดในระบบตรงกับที่บาร์เห็น")).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC4-overrides-empty.png` });

  await subTab(page, /^ยังมีของ/, [{ kind: "overridesMode", mode: "error" }]);
  const alert = page.getByRole("alert").filter({ has: page.getByRole("button", { name: "ลองอีกครั้ง" }) });
  await expect(alert).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC4-overrides-error.png` });
  await control(page, { kind: "overridesMode", mode: null });
  await alert.getByRole("button", { name: "ลองอีกครั้ง" }).click();
  await expect(overrides(page)).toBeVisible();
});

test("AC 5: ตรวจแล้ว with a note — one POST, Toast, the row and the count update (P-5)", async ({ page }) => {
  await subTab(page, /^ยังมีของ/);
  await overrideRow(page, "Gin").getByRole("button", { name: "ตรวจแล้ว" }).click();

  const dialog = page.getByRole("alertdialog", { name: "ตรวจแล้ว · Gin" });
  await expect(dialog).toContainText("Beam บอกว่ายังมี 0 ขวด + 300 ml · ยังรอเปิดของใหม่หรือนับครั้งถัดไป");
  await dialog.getByRole("textbox", { name: "บันทึกผลตรวจ (ไม่บังคับ)" }).fill("นับแล้ว ยังมีจริง");
  await page.screenshot({ path: `${PROOF}/AC5-check-dialog.png` });
  await dialog.getByRole("button", { name: "ตรวจแล้ว", exact: true }).click();

  await expect(toast(page, "ตรวจแล้ว")).toContainText("Gin");
  await expect(dialog).toHaveCount(0);
  await expect(overrideRow(page, "Gin")).toContainText(`ตรวจแล้ว · Beam ${dayOf(0)}`);
  await expect(overrideRow(page, "Gin").getByRole("button", { name: "ตรวจแล้ว" })).toHaveCount(0);
  await expect(subTabs(page).getByRole("tab", { name: /^ยังมีของ/ })).toHaveText("ยังมีของ (1)");
  const posts = await checkWrites(page);
  expect(posts).toHaveLength(1);
  expect(posts[0]?.body).toEqual({ note: "นับแล้ว ยังมีจริง" });
  await page.screenshot({ path: `${PROOF}/AC5-checked.png` });
});

test("AC 5: a network failure keeps the dialog; a missing row refetches and closes it", async ({ page }) => {
  await subTab(page, /^ยังมีของ/, [{ kind: "failCheckOnce", value: "network" }]);
  await overrideRow(page, "Gin").getByRole("button", { name: "ตรวจแล้ว" }).click();
  const dialog = page.getByRole("alertdialog", { name: "ตรวจแล้ว · Gin" });
  await dialog.getByRole("button", { name: "ตรวจแล้ว", exact: true }).click();
  await expect(toast(page, "บันทึกไม่สำเร็จ")).toContainText("ยังไม่ได้บันทึก — กดอีกครั้ง");
  await expect(dialog).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC5-check-error.png` });
  await dialog.getByRole("button", { name: "ยกเลิก" }).click();

  await control(page, { kind: "checkMissing" });
  await overrideRow(page, "Jameson").getByRole("button", { name: "ตรวจแล้ว" }).click();
  const jameson = page.getByRole("alertdialog", { name: "ตรวจแล้ว · Jameson" });
  await expect(jameson).toContainText("ต้น บอกว่ายังมี 0 ขวด + 100 ml · ขาด 30 ml (฿45.00) ยังนับรวมใน ของหาย");
  await jameson.getByRole("button", { name: "ตรวจแล้ว", exact: true }).click();
  await expect(toast(page, "ไม่พบรายการนี้")).toContainText("รายการอาจถูกลบไปแล้ว");
  await expect(jameson).toHaveCount(0);
});

test("AC 11: 390 — the sub-tab row scrolls and keeps all four; claims are cards", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/pos/stock");
  await tabs(page).getByRole("tab", { name: "นับ / ของหาย" }).click();
  await expect(subTabs(page).getByRole("tab")).toHaveCount(4);
  await subTabs(page).getByRole("tab", { name: "ประวัติ", exact: true }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/history$/);
  await subTabs(page).getByRole("tab", { name: /^ยังมีของ/ }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/overrides$/);

  await expect(overrides(page)).toHaveCount(0);
  const cards = page.getByRole("list", { name: "ยังมีของ" }).getByRole("listitem");
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toContainText("Gin");
  await expect(cards.nth(0)).toContainText("รอตรวจ");
  await expect(cards.nth(0).getByRole("button", { name: "ตรวจแล้ว" })).toBeVisible();
  await expect(cards.nth(1)).toContainText("ขาด 30 ml · ฿45.00 (รวมในของหาย)");
  await page.screenshot({ path: `${PROOF}/AC11-overrides-390.png`, fullPage: true });
});
