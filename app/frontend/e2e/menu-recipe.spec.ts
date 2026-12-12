import { expect, test, type Page } from "@playwright/test";

// BRIEF-099 AC 12–18 — the ตัดสต็อก section of the menu editor, on the MSW mocks (P-13).
test.use({ viewport: { width: 1280, height: 1000 } });

const MOJITO = "22222222-2222-4222-8222-222222222222";
const MOJITO_LARGE = "55555555-5555-4555-8555-555555555555";

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

interface StockItemRef {
  id: string;
  name: string;
}

interface MenuItemRef {
  id: string;
  name: string;
  variants: Array<{ id: string; name: string; isAvailable: boolean }>;
}

// The stock mock controls are part of the build (P-13): assert they exist, so a missing one fails as an assertion.
async function expectStockMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { stock?: unknown } }).__posMock?.stock))
    .toBe("object");
}

async function writes(page: Page): Promise<WriteEntry[]> {
  await expectStockMock(page);
  return page.evaluate(() => (window as unknown as { __posMock: { stock: { writes: () => WriteEntry[] } } }).__posMock.stock.writes());
}

async function failRecipePut(page: Page, nth: number) {
  await expectStockMock(page);
  await page.evaluate(
    (n) => (window as unknown as { __posMock: { stock: { control: (v: unknown) => void } } }).__posMock.stock.control({ kind: "failRecipePut", nth: n }),
    nth,
  );
}

async function stockItemId(page: Page, name: string): Promise<string> {
  const items = await page.evaluate(async () => (await (await fetch("http://localhost:3011/api/inventory/items")).json()).data as StockItemRef[]);
  const found = items.find((item) => item.name === name);
  if (!found) throw new Error(`stock item ${name} missing from the mock`);
  return found.id;
}

async function menuItem(page: Page, name: string): Promise<MenuItemRef> {
  const items = await page.evaluate(async () => (await (await fetch("http://localhost:3011/api/menu/items")).json()).data.items as MenuItemRef[]);
  const found = items.find((item) => item.name === name);
  if (!found) throw new Error(`menu item ${name} missing from the mock`);
  return found;
}

const recipeSection = (page: Page) => page.getByRole("region", { name: "ตัดสต็อก" });
const variantRecipe = (page: Page, variant: string) => recipeSection(page).getByRole("group", { name: `ตัดสต็อก ${variant}` });
const line = (page: Page, variant: string, item: string) =>
  variantRecipe(page, variant).getByRole("listitem").filter({ hasText: item });

async function openMenuItem(page: Page, name: string) {
  await page.goto("/pos/menu");
  await page.getByRole("rowheader", { name }).click();
  await expect(page.getByRole("heading", { name: "แก้ไขเมนู" })).toBeVisible();
}

async function pick(page: Page, variant: string, search: string, item: string) {
  const add = variantRecipe(page, variant).getByRole("button", { name: "เพิ่มวัตถุดิบ" });
  await expect(add).toBeVisible();
  await add.click();
  const picker = page.getByRole("dialog", { name: "เลือกรายการสต็อก" });
  await picker.getByRole("searchbox", { name: "ค้นหารายการสต็อก" }).fill(search);
  await picker.getByRole("option", { name: new RegExp(`^${item}`) }).click();
  await expect(picker).toHaveCount(0);
}

async function fillNewGinTonic(page: Page) {
  await page.goto("/pos/menu");
  await page.getByRole("button", { name: "เพิ่มเมนูใหม่" }).click();
  await page.getByRole("textbox", { name: "ชื่อเมนู" }).fill("จินโทนิค");
  await page.getByRole("button", { name: /หมวด/ }).click();
  await page.getByRole("option", { name: "ค็อกเทล" }).click();
  await page.getByText("บาร์", { exact: true }).click();
  await page.getByRole("textbox", { name: "ราคา" }).fill("180");
  await page.getByRole("button", { name: "เพิ่มตัวเลือก" }).click();
  await page.getByRole("textbox", { name: "ชื่อตัวเลือก" }).nth(1).fill("ดับเบิล");
  await page.getByRole("textbox", { name: "ราคา" }).nth(1).fill("260");
  await pick(page, "ปกติ", "gin", "Gin");
  await line(page, "ปกติ", "Gin").getByRole("textbox", { name: "จำนวนที่ใช้" }).fill("30");
  await pick(page, "ดับเบิล", "gin", "Gin");
  await line(page, "ดับเบิล", "Gin").getByRole("textbox", { name: "จำนวนที่ใช้" }).fill("60");
}

test("AC-12 the editor shows each variant's recipe, C lines as ไม่นับ, and the cost per drink", async ({ page }) => {
  await openMenuItem(page, "โมฮิโต้");
  await expect(line(page, "ปกติ", "Jameson").getByRole("textbox", { name: "จำนวนที่ใช้" })).toHaveValue("45");
  await expect(line(page, "ปกติ", "Jameson")).toContainText("ml");
  await expect(line(page, "ปกติ", "Syrup").getByRole("textbox", { name: "จำนวนที่ใช้" })).toHaveValue("20");
  await expect(line(page, "ปกติ", "มะนาว")).toContainText("ไม่นับ");
  await expect(line(page, "ปกติ", "มะนาว").getByRole("textbox", { name: "จำนวนที่ใช้" })).toHaveCount(0);
  await expect(variantRecipe(page, "ใหญ่")).toContainText("ไม่ตัดสต็อก — ตัวเลือกนี้ไม่นับสต็อก");
  await expect(variantRecipe(page, "ปกติ")).toContainText("ต้นทุนวัตถุดิบ ≈ ฿69.50 · 39% ของราคา");
});

test("AC-13 the picker searches active items, a zero qty blocks Save, a picked item is not offered twice", async ({ page }) => {
  await openMenuItem(page, "โมฮิโต้");
  await pick(page, "ใหญ่", "gin", "Gin");
  const qty = line(page, "ใหญ่", "Gin").getByRole("textbox", { name: "จำนวนที่ใช้" });
  await qty.fill("0");
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(line(page, "ใหญ่", "Gin")).toContainText("ใส่มากกว่า 0");
  expect((await writes(page)).filter((entry) => entry.method !== "GET")).toHaveLength(0);

  await variantRecipe(page, "ใหญ่").getByRole("button", { name: "เพิ่มวัตถุดิบ" }).click();
  const picker = page.getByRole("dialog", { name: "เลือกรายการสต็อก" });
  await expect(picker.getByRole("option", { name: /^Jameson/ })).toBeVisible();
  await expect(picker.getByRole("option", { name: /^Gin/ })).toHaveCount(0);
  await expect(picker.getByRole("option", { name: /^Bulleit/ })).toHaveCount(0);
});

test("AC-14 saving an existing menu PATCHes first, then PUTs only the changed variant", async ({ page }) => {
  await openMenuItem(page, "โมฮิโต้");
  await pick(page, "ใหญ่", "gin", "Gin");
  await line(page, "ใหญ่", "Gin").getByRole("textbox", { name: "จำนวนที่ใช้" }).fill("60");
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(page).toHaveURL(/\/pos\/menu\?highlight=/);

  const gin = await stockItemId(page, "Gin");
  const log = await writes(page);
  expect(log.map((entry) => `${entry.method} ${new URL(entry.url).pathname}`)).toEqual([
    `PATCH /api/menu/items/${MOJITO}`,
    `PUT /api/menu/variants/${MOJITO_LARGE}/ingredients`,
  ]);
  expect(log[1]?.body).toEqual({ lines: [{ inventoryItemId: gin, quantity: "60" }] });
});

test("AC-15 a new menu POSTs, then PUTs each variant to the id its name got", async ({ page }) => {
  await fillNewGinTonic(page);
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(page).toHaveURL(/\/pos\/menu\?highlight=/);

  const gin = await stockItemId(page, "Gin");
  const created = await menuItem(page, "จินโทนิค");
  const idOf = (name: string) => created.variants.find((variant) => variant.name === name && variant.isAvailable)?.id;
  const log = await writes(page);
  expect(log.map((entry) => `${entry.method} ${new URL(entry.url).pathname}`)).toEqual([
    "POST /api/menu/items",
    `PUT /api/menu/variants/${idOf("ปกติ")}/ingredients`,
    `PUT /api/menu/variants/${idOf("ดับเบิล")}/ingredients`,
  ]);
  expect(log[1]?.body).toEqual({ lines: [{ inventoryItemId: gin, quantity: "30" }] });
  expect(log[2]?.body).toEqual({ lines: [{ inventoryItemId: gin, quantity: "60" }] });
});

test("AC-15 two new variants with the same name, one with lines, block the save", async ({ page }) => {
  await page.goto("/pos/menu");
  await page.getByRole("button", { name: "เพิ่มเมนูใหม่" }).click();
  await page.getByRole("textbox", { name: "ชื่อเมนู" }).fill("จินโซดา");
  await page.getByRole("button", { name: /หมวด/ }).click();
  await page.getByRole("option", { name: "ค็อกเทล" }).click();
  await page.getByText("บาร์", { exact: true }).click();
  await page.getByRole("textbox", { name: "ราคา" }).fill("180");
  await pick(page, "ปกติ", "gin", "Gin");
  await line(page, "ปกติ", "Gin").getByRole("textbox", { name: "จำนวนที่ใช้" }).fill("30");
  await page.getByRole("button", { name: "เพิ่มตัวเลือก" }).click();
  await page.getByRole("textbox", { name: "ชื่อตัวเลือก" }).nth(1).fill("ปกติ");
  await page.getByRole("textbox", { name: "ราคา" }).nth(1).fill("200");
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();

  await expect(page.getByText("ชื่อตัวเลือกซ้ำ").first()).toBeVisible();
  await expect(page).toHaveURL(/\/pos\/menu\/new$/);
  expect(await writes(page)).toHaveLength(0);
});

test("AC-16 a failed second PUT names the variant; ลองอีกครั้ง resumes from it only", async ({ page }) => {
  await fillNewGinTonic(page);
  await failRecipePut(page, 2);
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();

  const alert = page.getByRole("alert").filter({ hasText: "ดับเบิล" });
  await expect(alert).toBeVisible();
  await expect(page).toHaveURL(/\/pos\/menu\/new$/);
  const before = await writes(page);
  expect(before.map((entry) => entry.method)).toEqual(["POST", "PUT", "PUT"]);

  await page.getByRole("button", { name: "ลองอีกครั้ง" }).click();
  await expect(page).toHaveURL(/\/pos\/menu\?highlight=/);
  await expect(page.getByText("บันทึกเมนูแล้ว")).toBeVisible();
  const after = await writes(page);
  expect(after).toHaveLength(4);
  expect(after[3]?.method).toBe("PUT");
  expect(after[3]?.url).toBe(before[2]?.url);
});

test("AC-17 an archived item is flagged but Save stays enabled", async ({ page }) => {
  await openMenuItem(page, "สิงห์");
  await expect(line(page, "ปกติ", "Bulleit")).toContainText("ปิดใช้งานแล้ว");
  await expect(page.getByRole("button", { name: "บันทึก", exact: true })).toBeEnabled();
});

test("AC-17 a food item's ชิ้น line at 390 px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/pos/menu/33333333-3333-4333-8333-333333333333");
  await expect(line(page, "ปกติ", "ปีกไก่").getByRole("textbox", { name: "จำนวนที่ใช้" })).toHaveValue("6");
  await expect(line(page, "ปกติ", "ปีกไก่")).toContainText("ชิ้น");
});

test("AC-18 menu:write without inventory:manage sees a read-only count and never loads stock items", async ({ page }) => {
  const stockReads: string[] = [];
  page.on("request", (req) => {
    if (new URL(req.url()).pathname.startsWith("/api/inventory/items")) stockReads.push(req.url());
  });
  await page.addInitScript(() => sessionStorage.setItem("pos-mock-role", "menu_writer"));
  await openMenuItem(page, "โมฮิโต้");
  await expect(variantRecipe(page, "ปกติ")).toContainText("ตัดสต็อก 3 รายการ");
  await expect(recipeSection(page).getByRole("button", { name: "เพิ่มวัตถุดิบ" })).toHaveCount(0);
  await expect(recipeSection(page)).not.toContainText("ต้นทุนวัตถุดิบ");
  expect(stockReads).toEqual([]);
});

test("AC-18 a charge item has no ตัดสต็อก section", async ({ page }) => {
  await openMenuItem(page, "สิงห์");
  await expect(recipeSection(page)).toBeVisible();
  await page.getByText("ค่าบริการ", { exact: true }).click();
  await expect(page.getByRole("radio", { name: /ค่าบริการ/ })).toBeChecked();
  await expect(recipeSection(page)).toHaveCount(0);
});
