import { expect, test, type Locator, type Page } from "@playwright/test";

// BRIEF-134 AC 7–10 — ค่าใช้จ่ายประจำ, หมวด and the denied state on the MSW mocks (§6, P-3, P-5, P-9).
// Clock: พฤ. 10 ธ.ค. 2569 10:00 Bangkok. The categories cases start on the default 30-row fixture (§6 row 8–9).
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

const NOW = new Date("2026-12-10T03:00:00Z");
const PROOF = "../../.field-kit/proof";
const cat = (n: number) => `f1000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const tpl = (n: number) => `f2000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const RENT_CAT = cat(1);
const REPAIR_CAT = cat(5);
const ADS_CAT = cat(8);
const OTHER_CAT = cat(7);
const RENT = tpl(1);
const CLEANING = tpl(2);
const PAGES = ["/pos/reports/pnl/expenses", "/pos/reports/pnl/recurring", "/pos/reports/pnl/categories"];

async function expectFinanceMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { finance?: unknown } }).__posMock?.finance))
    .toBe("object");
}

async function writes(page: Page, method?: string, path?: RegExp): Promise<WriteEntry[]> {
  await expectFinanceMock(page);
  const all = await page.evaluate(() =>
    (window as unknown as { __posMock: { finance: { writes: () => WriteEntry[] } } }).__posMock.finance.writes(),
  );
  return all.filter((entry) => (!method || entry.method === method) && (!path || path.test(new URL(entry.url).pathname)));
}

const subNav = (page: Page) => page.getByRole("radiogroup", { name: "หน้า" });
const recTable = (page: Page) => page.getByRole("table", { name: "ค่าใช้จ่ายประจำ" });
const recRow = (page: Page, name: string) =>
  recTable(page).getByRole("row").filter({ has: page.getByRole("rowheader", { name, exact: true }) });
const recChip = (page: Page, label: string) =>
  page.getByRole("group", { name: "สถานะค่าใช้จ่ายประจำ" }).getByRole("button", { name: new RegExp(`^${label.replace("+", "\\+")}`) });
const catTable = (page: Page) => page.getByRole("table", { name: "หมวดค่าใช้จ่าย" });
const catRow = (page: Page, name: string) =>
  catTable(page).getByRole("row").filter({ has: page.getByRole("rowheader", { name, exact: true }) });
const menuOf = (page: Page, name: string) => catRow(page, name).getByRole("button", { name: new RegExp(`^เมนู ${name}`) });

async function at(page: Page, path: string) {
  await page.clock.setFixedTime(NOW);
  await page.goto(path);
}

async function openRecurring(page: Page) {
  await at(page, "/pos/reports/pnl/recurring");
  await expect(page.getByRole("heading", { level: 1, name: "ค่าใช้จ่ายประจำ" })).toBeVisible();
  await expect(recTable(page).getByRole("rowheader")).toHaveCount(4);
}

/** Categories for พ.ย. 2569: pick the month on ค่าใช้จ่าย, then move by the sub-nav (P-2: the month is shared). */
async function openCategories(page: Page) {
  await at(page, "/pos/reports/pnl/expenses");
  await page.locator("main").getByRole("button", { name: /เดือน/ }).click();
  await page.getByRole("option", { name: "พ.ย. 2569", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "ค่าใช้จ่าย · พ.ย. 2569" })).toBeVisible();
  await subNav(page).getByRole("radio", { name: "หมวด", exact: true }).click();
  await expect(page).toHaveURL(/\/pos\/reports\/pnl\/categories/);
  await expect(page.getByRole("heading", { level: 1, name: "หมวดค่าใช้จ่าย" })).toBeVisible();
  await expect(catTable(page).getByRole("columnheader", { name: "พ.ย. (30)" })).toBeVisible();
}

async function enterPin(dialog: Locator, pin: string) {
  for (const digit of pin) await dialog.getByRole("button", { name: digit, exact: true }).click();
}

test.describe("AC 7 — recurring costs", () => {
  test("list, filters and badges from the API status (recurring·1, P-9)", async ({ page }) => {
    await openRecurring(page);
    await expect(recChip(page, "ใช้อยู่ + เริ่มเร็วๆ นี้")).toContainText("4");
    await expect(recChip(page, "สิ้นสุดแล้ว")).toContainText("1");
    await expect(recRow(page, "ค่าเช่า")).toContainText("ใช้อยู่");
    await expect(recRow(page, "ค่าเช่า")).toContainText("฿25,000.00");
    await expect(recRow(page, "ค่าเช่า")).toContainText("ม.ค. 2569 → ไม่มีกำหนด");
    await expect(recRow(page, "ดูแลเครื่องทำน้ำแข็ง")).toContainText("เริ่มเดือนหน้า");
    // P-5: change is not offered on an upcoming template.
    await expect(recRow(page, "ดูแลเครื่องทำน้ำแข็ง").getByRole("button", { name: "เปลี่ยนจำนวน ดูแลเครื่องทำน้ำแข็ง" })).toHaveCount(0);
    await expect(recRow(page, "ดูแลเครื่องทำน้ำแข็ง").getByRole("button", { name: "สิ้นสุด ดูแลเครื่องทำน้ำแข็ง" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC7-recurring-list.png`, fullPage: true });

    await recChip(page, "สิ้นสุดแล้ว").click();
    await expect(recTable(page).getByRole("rowheader")).toHaveText(["ค่าลิขสิทธิ์เพลง"]);
    await expect(recRow(page, "ค่าลิขสิทธิ์เพลง")).toContainText("สิ้นสุดแล้ว");
    await expect(recRow(page, "ค่าลิขสิทธิ์เพลง")).toContainText("ม.ค. 2569 → มิ.ย. 2569");
    await expect(recRow(page, "ค่าลิขสิทธิ์เพลง").getByRole("button")).toHaveCount(0);
  });

  test("add: first month from 3 options → row ใช้อยู่", async ({ page }) => {
    await openRecurring(page);
    await page.getByRole("button", { name: "เพิ่มค่าใช้จ่ายประจำ" }).click();
    const dialog = page.getByRole("dialog", { name: "เพิ่มค่าใช้จ่ายประจำ" });
    await dialog.getByRole("textbox", { name: "ชื่อรายการ" }).fill("ค่าบริการ POS");
    await dialog.getByRole("button", { name: /หมวด/ }).click();
    await page.getByRole("option", { name: "อื่นๆ", exact: true }).click();
    await dialog.getByRole("textbox", { name: "จำนวน / เดือน" }).fill("590");
    await dialog.getByRole("button", { name: /เริ่มเดือน/ }).click();
    await expect(page.getByRole("option")).toHaveText(["ธ.ค. 2569 (เดือนนี้)", "ม.ค. 2570", "ก.พ. 2570"]);
    await page.getByRole("option", { name: "ธ.ค. 2569 (เดือนนี้)", exact: true }).click();
    await dialog.getByRole("button", { name: "เพิ่ม", exact: true }).click();

    await expect(dialog).toHaveCount(0);
    const posts = await writes(page, "POST", /\/api\/recurring-expenses$/);
    expect(posts.map((entry) => entry.body)).toEqual([
      { categoryId: OTHER_CAT, name: "ค่าบริการ POS", amount: "590.00", firstMonth: "2026-12" },
    ]);
    await expect(recRow(page, "ค่าบริการ POS")).toContainText("ใช้อยู่");
    await expect(recRow(page, "ค่าบริการ POS")).toContainText("ธ.ค. 2569 → ไม่มีกำหนด");
  });

  test("J2: change ค่าเช่า to ฿27,000 → end then POST next month; old shows สิ้นสุดแล้ว", async ({ page }) => {
    await openRecurring(page);
    await recRow(page, "ค่าเช่า").getByRole("button", { name: "เปลี่ยนจำนวน ค่าเช่า" }).click();
    const dialog = page.getByRole("dialog", { name: "เปลี่ยนจำนวน · ค่าเช่า" });
    await expect(dialog).toContainText("ตอนนี้ ฿25,000.00 / เดือน ตั้งแต่ ม.ค. 2569 · เดือนที่ผ่านมาคงเดิม");
    await dialog.getByRole("textbox", { name: "จำนวนใหม่ / เดือน" }).fill("27000");
    await expect(dialog).toContainText("อันเดิมสิ้นสุด ธ.ค. 2569 (นับถึงเดือนนี้)");
    await expect(dialog).toContainText("อันใหม่ ฿27,000.00 เริ่ม ม.ค. 2570");
    await expect(dialog.getByRole("button", { name: /เริ่มใช้เดือน/ })).toHaveCount(0);
    await dialog.getByRole("button", { name: "บันทึกการเปลี่ยน", exact: true }).click();

    await expect(page.getByText("เปลี่ยนค่าเช่าแล้ว")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    const recurringWrites = (await writes(page, "POST")).filter((entry) => /\/api\/recurring-expenses/.test(entry.url));
    expect(recurringWrites.map((entry) => new URL(entry.url).pathname)).toEqual([
      `/api/recurring-expenses/${RENT}/end`,
      "/api/recurring-expenses",
    ]);
    expect(recurringWrites[1]?.body).toEqual({ categoryId: RENT_CAT, name: "ค่าเช่า", amount: "27000.00", firstMonth: "2027-01" });

    await expect(recRow(page, "ค่าเช่า")).toContainText("เริ่มเดือนหน้า");
    await expect(recRow(page, "ค่าเช่า")).toContainText("฿27,000.00");
    await expect(recRow(page, "ค่าเช่า")).toContainText("ม.ค. 2570 → ไม่มีกำหนด");
    await page.screenshot({ path: `${PROOF}/AC7-recurring-changed.png`, fullPage: true });
    await recChip(page, "สิ้นสุดแล้ว").click();
    await expect(recRow(page, "ค่าเช่า")).toContainText("สิ้นสุดแล้ว");
    await expect(recRow(page, "ค่าเช่า")).toContainText("ม.ค. 2569 → ธ.ค. 2569");
  });

  test("end ค่าจ้างทำความสะอาด → badge สิ้นสุดแล้ว (recurring·2–3)", async ({ page }) => {
    await openRecurring(page);
    await recRow(page, "ค่าจ้างทำความสะอาด").getByRole("button", { name: "สิ้นสุด ค่าจ้างทำความสะอาด" }).click();
    const dialog = page.getByRole("dialog", { name: "สิ้นสุด · ค่าจ้างทำความสะอาด?" });
    await expect(dialog).toContainText("นับถึง ธ.ค. 2569 แล้วหยุด");
    await expect(dialog.getByRole("button", { name: /เดือนสุดท้ายที่นับ/ })).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC7-recurring-end.png` });
    await dialog.getByRole("button", { name: "สิ้นสุด", exact: true }).click();

    await expect(dialog).toHaveCount(0);
    const ends = await writes(page, "POST", new RegExp(`/api/recurring-expenses/${CLEANING}/end$`));
    expect(ends).toHaveLength(1);
    await recChip(page, "สิ้นสุดแล้ว").click();
    await expect(recRow(page, "ค่าจ้างทำความสะอาด")).toContainText("สิ้นสุดแล้ว");
    await expect(recRow(page, "ค่าจ้างทำความสะอาด")).toContainText("มี.ค. 2569 → ธ.ค. 2569");
  });
});

test.describe("AC 8 — categories", () => {
  test("list with counts for the shared month; system row locked (recurring·4)", async ({ page }) => {
    await openCategories(page);
    await expect(catTable(page).getByRole("rowheader")).toHaveText([
      "ค่าเช่า",
      "ค่าแรง",
      "ค่าน้ำค่าไฟ",
      "ค่านักดนตรี",
      "ค่าซ่อม",
      "วัตถุดิบไม่นับสต็อก",
      "อื่นๆ",
      "ค่าโฆษณา",
    ]);
    const counts: Array<[string, string, string]> = [
      ["ค่าเช่า", "1", "1"],
      ["ค่าแรง", "2", "0"],
      ["ค่าน้ำค่าไฟ", "1", "0"],
      ["ค่านักดนตรี", "4", "0"],
      ["ค่าซ่อม", "1", "1"],
      ["วัตถุดิบไม่นับสต็อก", "12", "0"],
      ["อื่นๆ", "9", "2"],
      ["ค่าโฆษณา", "0", "0"],
    ];
    for (const [name, expenses, templates] of counts) {
      await expect(catRow(page, name).getByRole("cell").nth(0)).toHaveText(expenses);
      await expect(catRow(page, name).getByRole("cell").nth(1)).toHaveText(templates);
    }
    await expect(catRow(page, "ค่าโฆษณา")).toContainText("ปิดใช้");
    await expect(catRow(page, "ค่าเช่า")).toContainText("ใช้อยู่");
    const system = catRow(page, "วัตถุดิบไม่นับสต็อก");
    await expect(system).toContainText("ระบบ");
    await expect(system.getByRole("button")).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC8-categories.png`, fullPage: true });
  });

  test("add, rename and deactivate from the row menu (recurring·5, ·6, ·11)", async ({ page }) => {
    await openCategories(page);
    await page.getByRole("button", { name: "เพิ่มหมวด" }).click();
    const add = page.getByRole("dialog", { name: "เพิ่มหมวด" });
    await add.getByRole("textbox", { name: "ชื่อหมวด" }).fill("ค่าการตลาด");
    await add.getByRole("button", { name: "เพิ่มหมวด", exact: true }).click();
    await expect(add).toHaveCount(0);
    await expect(catRow(page, "ค่าการตลาด")).toContainText("ใช้อยู่");

    await menuOf(page, "ค่าซ่อม").click();
    await expect(page.getByRole("menuitem")).toHaveText(["เปลี่ยนชื่อ", "ปิดใช้", "ลบหมวด"]);
    await page.screenshot({ path: `${PROOF}/AC8-category-menu.png` });
    await page.getByRole("menuitem", { name: "เปลี่ยนชื่อ" }).click();
    const rename = page.getByRole("dialog", { name: "เปลี่ยนชื่อหมวด" });
    await expect(rename.getByRole("textbox", { name: "ชื่อหมวด" })).toHaveValue("ค่าซ่อม");
    await rename.getByRole("textbox", { name: "ชื่อหมวด" }).fill("ค่าซ่อมบำรุง");
    await rename.getByRole("button", { name: "บันทึก", exact: true }).click();
    await expect(rename).toHaveCount(0);
    await expect(catRow(page, "ค่าซ่อมบำรุง")).toBeVisible();

    await menuOf(page, "ค่าซ่อมบำรุง").click();
    await page.getByRole("menuitem", { name: "ปิดใช้" }).click();
    await expect(page.getByText("ปิดใช้งาน ค่าซ่อมบำรุง แล้ว")).toBeVisible();
    await expect(catRow(page, "ค่าซ่อมบำรุง")).toContainText("ปิดใช้");

    expect((await writes(page, "POST", /\/api\/expense-categories$/)).map((entry) => entry.body)).toEqual([{ name: "ค่าการตลาด" }]);
    expect((await writes(page, "PATCH", new RegExp(`/api/expense-categories/${REPAIR_CAT}$`))).map((entry) => entry.body)).toEqual([
      { name: "ค่าซ่อมบำรุง" },
      { isActive: false },
    ]);
  });
});

test.describe("AC 9 — delete a category with a PIN", () => {
  test("J3: ค่าซ่อม lists its expenses and templates, wrong PIN, then deleted (recurring·7, ·9, ·10)", async ({ page }) => {
    await openCategories(page);
    await menuOf(page, "ค่าซ่อม").click();
    await page.getByRole("menuitem", { name: "ลบหมวด" }).click();

    const confirm = page.getByRole("dialog", { name: "ลบหมวด ค่าซ่อม?" });
    await expect(confirm).toContainText('ยังอยู่ใน P&L เดิม แสดงเป็น "ค่าซ่อม (ลบแล้ว)" · หมวดจะหายจากตัวเลือกทุกที่');
    await expect(confirm).toContainText("ค่าใช้จ่าย 12 รายการ · ฿21,840.00 (ก.พ.–พ.ย. 2569)");
    await expect(confirm).toContainText("ล่าสุด 3 รายการ");
    await expect(confirm).toContainText("ซ่อมเครื่องทำน้ำแข็ง");
    await expect(confirm).not.toContainText("ซ่อมเครื่องปั่น");
    await expect(confirm).toContainText("ดูแลเครื่องทำน้ำแข็ง ฿600.00 / เดือน");
    await expect(confirm).toContainText("จะสิ้นสุดวันนี้");
    await page.screenshot({ path: `${PROOF}/AC9-category-delete.png` });
    await confirm.getByRole("button", { name: "ดูทั้งหมด 12 รายการ" }).click();
    await expect(confirm).toContainText("ซ่อมเครื่องปั่น");

    await enterPin(confirm, "0000");
    await confirm.getByRole("button", { name: "ลบหมวด", exact: true }).click();
    await expect(confirm.getByText("PIN ไม่ถูกต้อง — ลองอีกครั้ง")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC9-category-pin-invalid.png` });
    await enterPin(confirm, "1234");
    await confirm.getByRole("button", { name: "ลบหมวด", exact: true }).click();

    await expect(page.getByText("ลบหมวด ค่าซ่อม แล้ว")).toBeVisible();
    await expect(confirm).toHaveCount(0);
    await expect(catRow(page, "ค่าซ่อม")).toHaveCount(0);
    await expect(catTable(page).getByRole("columnheader", { name: "พ.ย. (29)" })).toBeVisible();
    const deletes = await writes(page, "DELETE", new RegExp(`/api/expense-categories/${REPAIR_CAT}$`));
    expect(deletes.map((entry) => entry.body)).toEqual([{ pin: "0000" }, { pin: "1234" }]);
    await page.screenshot({ path: `${PROOF}/AC9-category-deleted.png`, fullPage: true });

    await subNav(page).getByRole("radio", { name: "ค่าใช้จ่าย", exact: true }).click();
    await expect(page).toHaveURL(/\/pos\/reports\/pnl\/expenses/);
    const repair = page
      .getByRole("table", { name: "ค่าใช้จ่าย" })
      .getByRole("row")
      .filter({ has: page.getByRole("rowheader", { name: "ซ่อมเครื่องทำน้ำแข็ง", exact: true }) });
    await expect(repair).toContainText("ค่าซ่อม (ลบแล้ว)");
  });

  test("empty category ค่าโฆษณา (recurring·8)", async ({ page }) => {
    await openCategories(page);
    await menuOf(page, "ค่าโฆษณา").click();
    await page.getByRole("menuitem", { name: "ลบหมวด" }).click();
    const confirm = page.getByRole("dialog", { name: "ลบหมวด ค่าโฆษณา?" });
    await expect(confirm).toContainText("ไม่มีค่าใช้จ่ายและค่าใช้จ่ายประจำในหมวดนี้");
    await enterPin(confirm, "1234");
    await confirm.getByRole("button", { name: "ลบหมวด", exact: true }).click();
    await expect(confirm).toHaveCount(0);
    await expect(catRow(page, "ค่าโฆษณา")).toHaveCount(0);
    expect(await writes(page, "DELETE", new RegExp(`/api/expense-categories/${ADS_CAT}$`))).toHaveLength(1);
  });
});

test.describe("AC 10 — no finance:manage", () => {
  test("each page shows the shared denied screen and calls no finance route; no entry link", async ({ page }) => {
    const financeCalls: string[] = [];
    page.on("request", (request) => {
      if (/\/api\/(expenses|expense-categories|recurring-expenses)/.test(request.url())) financeCalls.push(request.url());
    });
    await at(page, "/pos/reports");
    await expect(page.getByRole("heading", { level: 1, name: "รายงาน" })).toBeVisible();
    await page.evaluate(() => (window as unknown as { __posMock: { setRole: (role: string) => void } }).__posMock.setRole("no_finance"));

    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "ไม่มีสิทธิ์" })).toBeVisible();
    }
    await page.screenshot({ path: `${PROOF}/AC10-finance-denied.png` });
    await page.goto("/pos/reports");
    await expect(page.getByRole("heading", { level: 1, name: "รายงาน" })).toBeVisible();
    await expect(page.getByText("กำไรขาดทุน · ค่าใช้จ่าย", { exact: true })).toHaveCount(0);
    expect(financeCalls).toEqual([]);
  });

  test("owner: the entry link on รายงาน opens ค่าใช้จ่าย", async ({ page }) => {
    await at(page, "/pos/reports");
    await page.getByText("กำไรขาดทุน · ค่าใช้จ่าย", { exact: true }).click();
    await expect(page).toHaveURL(/\/pos\/reports\/pnl\/expenses$/);
    await expect(page.getByRole("heading", { level: 1, name: "ค่าใช้จ่าย · ธ.ค. 2569" })).toBeVisible();
    // FE-52: this brief's own items only — F⑤ prepends P&L and กำไรต่อเมนู (P-1).
    for (const label of ["ค่าใช้จ่าย", "ค่าใช้จ่ายประจำ", "หมวด"]) {
      await expect(subNav(page).getByRole("radio", { name: label, exact: true })).toBeVisible();
    }
    await expect(subNav(page).getByRole("radio", { name: "ค่าใช้จ่าย", exact: true })).toHaveAttribute("aria-checked", "true");
  });
});
