import { expect, test, type Page } from "@playwright/test";

// BRIEF-126 AC 1–6 — the stock list fixes (DEFECT-019 / 020 / 021), on the MSW mocks. Mock state lives in the page:
// a test opens a page, sets its controls, then reaches /pos/stock through the rail (client navigation).
test.use({ viewport: { width: 1280, height: 1000 } });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
}

type ListControl = { kind: "quantity"; item: string; value: string };

interface StockMock {
  control: (value: unknown) => void;
  writes: () => WriteEntry[];
  items: () => Array<{ id: string; auto86Enabled: boolean }>;
}

const GIN_ID = "a0000000-0000-4000-8000-000000000002";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function expectStockMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { stock?: unknown } }).__posMock?.stock))
    .toBe("object");
}

async function control(page: Page, value: ListControl) {
  await expectStockMock(page);
  await page.evaluate((arg) => (window as unknown as { __posMock: { stock: StockMock } }).__posMock.stock.control(arg), value);
}

async function ginOpenWrites(page: Page): Promise<WriteEntry[]> {
  await expectStockMock(page);
  const all = await page.evaluate(() => (window as unknown as { __posMock: { stock: StockMock } }).__posMock.stock.writes());
  return all.filter((entry) => entry.method === "POST" && entry.url.endsWith(`/inventory/items/${GIN_ID}/open`));
}

const rail = (page: Page) => page.getByRole("navigation", { name: "เมนูหลัก" });
const table = (page: Page) => page.getByRole("table", { name: "รายการสต็อก" });
// Bar rows are named by the item alone; manager rows are found by their name link (below 1280 the header also holds a second line).
const barRow = (page: Page, name: string) =>
  table(page).getByRole("row").filter({ has: page.getByRole("rowheader", { name, exact: true }) });
const managerRow = (page: Page, name: string) =>
  table(page).getByRole("row").filter({ has: page.getByRole("link", { name, exact: true }) });

async function stockViaRail(page: Page, controls: ListControl[] = []) {
  await page.goto("/pos/tables");
  for (const value of controls) await control(page, value);
  await rail(page).getByRole("link", { name: "สต็อก" }).click();
  await expect(table(page)).toBeVisible();
}

test.describe("bar", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("pos-mock-role", "staff"));
  });

  test("AC-1 an out item with a container can be opened: one POST with a fresh clientKey and the open toast (DEFECT-020)", async ({ page }) => {
    await stockViaRail(page);
    await expect(barRow(page, "Gin")).toContainText("หมด — รอรับของ");
    const open = barRow(page, "Gin").getByRole("button", { name: "เปิดของใหม่" });
    await expect(open).toBeVisible();
    await open.click();

    await expect(page.getByText("เปิด Gin ขวดใหม่แล้ว")).toBeVisible();
    const posts = await ginOpenWrites(page);
    expect(posts).toHaveLength(1);
    expect(String(posts[0]?.body?.clientKey)).toMatch(UUID);
  });

  test("AC-2 the out row does not say the menus are closed automatically (DEFECT-021)", async ({ page }) => {
    await stockViaRail(page);
    await expectStockMock(page);
    const items = await page.evaluate(() => (window as unknown as { __posMock: { stock: StockMock } }).__posMock.stock.items());
    expect(items.find((item) => item.id === GIN_ID)?.auto86Enabled).toBe(true);
    // Cells after the row header: คงเหลือ, the open container, the button.
    await expect(barRow(page, "Gin").getByRole("cell").nth(1)).toHaveText("หมด — รอรับของ");
    await expect(page.getByText("ปิดขายอัตโนมัติอยู่")).toHaveCount(0);
  });

  test("AC-3 negative stock shows a minus sign (U+2212) on the bar row", async ({ page }) => {
    await stockViaRail(page, [{ kind: "quantity", item: GIN_ID, value: "-20.000" }]);
    await expect(barRow(page, "Gin")).toContainText("−20 ml");
    await expect(page.getByText("-20 ml")).toHaveCount(0);
  });
});

test("AC-3 negative stock shows a minus sign (U+2212) on the manager row", async ({ page }) => {
  await stockViaRail(page, [{ kind: "quantity", item: GIN_ID, value: "-20.000" }]);
  await expect(managerRow(page, "Gin")).toContainText("−20 ml");
  await expect(page.getByText("-20 ml")).toHaveCount(0);
});

test("AC-4 at 1024 every name is readable, two columns are hidden and the name carries the category line (DEFECT-019)", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/pos/stock");
  await expect(table(page)).toBeVisible();

  for (const name of ["Gin", "Jameson", "Syrup", "ปีกไก่", "มะนาว"]) {
    const link = table(page).getByRole("link", { name, exact: true });
    await expect.poll(async () => (await link.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(200);
    await expect(link).toBeVisible();
  }
  await expect(table(page).getByRole("columnheader")).toHaveText(["ชื่อ", "คงเหลือ", "ภาชนะที่เปิดอยู่", "สถานะ"]);
  await expect(managerRow(page, "Gin").getByRole("rowheader").getByText("A · นับแม่น · ml · ขวด 700 ml", { exact: true })).toBeVisible();

  await table(page).getByRole("link", { name: "Gin", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/pos/stock/${GIN_ID}$`));
});

test("AC-5 at 1280 the table keeps its six columns and no line under the name", async ({ page }) => {
  await page.goto("/pos/stock");
  await expect(table(page)).toBeVisible();
  await expect(table(page).getByRole("columnheader")).toHaveText([
    "ชื่อ",
    "หมวด",
    "คงเหลือ",
    "ภาชนะที่เปิดอยู่",
    "สถานะ",
    "ปิดขายเมื่อหมด",
  ]);
  // toHaveText reads textContent, so a hidden second line would show up here too.
  await expect(table(page).getByRole("rowheader")).toHaveText(["Gin", "Jameson", "Syrup", "ปีกไก่", "มะนาว"]);
});

test("AC-6 at 390 the list is cards that fit the screen (DEFECT-019)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/pos/stock");
  const cards = page.getByRole("list", { name: "รายการสต็อก" });
  await expect(cards).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  await expect(cards.getByRole("listitem")).toHaveCount(5);

  const card = (name: string) => cards.getByRole("listitem").filter({ has: page.getByRole("link", { name, exact: true }) });
  const expected = [
    { name: "Gin", texts: ["A · นับแม่น · ml · ขวด 700 ml", "0 ขวด", "หมด", "หมด — รอรับของ"], open: true },
    { name: "Jameson", texts: ["A · นับแม่น · ml · ขวด 700 ml", "1 ขวด + 420 ml", "ใกล้หมด", "ขายไป 510 / 700 ml"], open: true },
    { name: "Syrup", texts: ["B · คร่าว ๆ · ml", "450 ml", "ปกติ"], open: false },
    { name: "ปีกไก่", texts: ["A · นับแม่น · ชิ้น", "40 ชิ้น", "ปกติ"], open: false },
    { name: "มะนาว", texts: ["C · ไม่นับ · ไม่มีคงเหลือ", "—"], open: false },
  ];
  for (const { name, texts, open } of expected) {
    await expect(card(name).getByRole("link", { name, exact: true })).toHaveAttribute("href", /\/pos\/stock\/[0-9a-f-]{36}$/);
    for (const text of texts) await expect(card(name)).toContainText(text);
    await expect(card(name).getByRole("button", { name: "เปิดของใหม่" })).toHaveCount(open ? 1 : 0);
  }

  expect(await cards.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  const box = await card("Jameson").getByRole("button", { name: "เปิดของใหม่" }).boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? Number.POSITIVE_INFINITY)).toBeLessThanOrEqual(390);
});
