import { expect, test, type Page } from "@playwright/test";

// BRIEF-134 AC 1–6, 11 — ค่าใช้จ่าย on the MSW mocks (§6, P-3 fixture). Clock: พฤ. 10 ธ.ค. 2569 10:00 Bangkok.
// The default fixture is 30 rows / ฿242,700.00 in พ.ย. 2569 (P-3, §6 row 8–9); the J1 save makes it 31 / ฿245,500.00.
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

type FinanceControl = { kind: "listMode"; mode: "empty" | "error" | null };

const NOW = new Date("2026-12-10T03:00:00Z");
const PROOF = "../../.field-kit/proof";
const cat = (n: number) => `f1000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const exp = (n: number) => `f3000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const UTILITIES = cat(3);
const ELECTRIC_OCT = exp(1);
const EXPENSES_PATH = "/pos/reports/pnl/expenses";

async function expectFinanceMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { finance?: unknown } }).__posMock?.finance))
    .toBe("object");
}

async function control(page: Page, value: FinanceControl) {
  await expectFinanceMock(page);
  await page.evaluate(
    (arg) => (window as unknown as { __posMock: { finance: { control: (v: unknown) => void } } }).__posMock.finance.control(arg),
    value,
  );
}

async function writes(page: Page, method: string, path: RegExp): Promise<WriteEntry[]> {
  await expectFinanceMock(page);
  const all = await page.evaluate(() =>
    (window as unknown as { __posMock: { finance: { writes: () => WriteEntry[] } } }).__posMock.finance.writes(),
  );
  return all.filter((entry) => entry.method === method && path.test(new URL(entry.url).pathname));
}

const table = (page: Page) => page.getByRole("table", { name: "ค่าใช้จ่าย" });
const row = (page: Page, title: string) =>
  table(page).getByRole("row").filter({ has: page.getByRole("rowheader", { name: title, exact: true }) });
const chips = (page: Page) => page.getByRole("group", { name: "ที่มา" });
const chip = (page: Page, label: string) => chips(page).getByRole("button", { name: new RegExp(`^${label}`) });
const monthButton = (page: Page) => page.locator("main").getByRole("button", { name: /เดือน/ });
const addDialog = (page: Page) => page.getByRole("dialog", { name: "บันทึกค่าใช้จ่าย" });
const editDialog = (page: Page) => page.getByRole("dialog", { name: "แก้ไขค่าใช้จ่าย" });
const totalOf = (page: Page) => page.getByTestId("expense-total");

async function openExpenses(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.goto(EXPENSES_PATH);
  await expect(page.getByRole("heading", { level: 1, name: "ค่าใช้จ่าย · ธ.ค. 2569" })).toBeVisible();
}

async function pickMonth(page: Page, label: string) {
  await monthButton(page).click();
  await page.getByRole("option", { name: label, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: `ค่าใช้จ่าย · ${label.replace(" (เดือนนี้)", "")}` })).toBeVisible();
}

async function openNovember(page: Page) {
  await openExpenses(page);
  await pickMonth(page, "พ.ย. 2569");
  await expect(table(page).getByRole("rowheader")).toHaveCount(30);
}

/** DD MM YYYY typed into the DateField's segments (en-GB order, as purchasing-receipts.spec.ts). */
async function typeDate(page: Page, dialog: ReturnType<Page["getByRole"]>, digits: string) {
  await dialog.getByRole("group", { name: "วันที่" }).getByRole("spinbutton").first().click();
  await page.keyboard.type(digits);
}

async function enterPin(dialog: ReturnType<Page["getByRole"]>, pin: string) {
  for (const digit of pin) await dialog.getByRole("button", { name: digit, exact: true }).click();
}

test.describe("AC 1 — the month's expenses", () => {
  test("month select, chips with counts, table and total (expenses·1)", async ({ page }) => {
    await openExpenses(page);
    await expect(monthButton(page)).toContainText("ธ.ค. 2569 (เดือนนี้)");
    await expect(page.getByRole("navigation", { name: "ตำแหน่งหน้า" })).toContainText("รายงาน › ค่าใช้จ่าย");

    await monthButton(page).click();
    const options = page.getByRole("option");
    await expect(options).toHaveCount(13);
    await expect(options.first()).toHaveText("ธ.ค. 2569 (เดือนนี้)");
    await expect(options.nth(1)).toHaveText("พ.ย. 2569");
    await expect(options.last()).toHaveText("ธ.ค. 2568");
    await page.getByRole("option", { name: "พ.ย. 2569", exact: true }).click();

    await expect(page.getByRole("heading", { level: 1, name: "ค่าใช้จ่าย · พ.ย. 2569" })).toBeVisible();
    await expect(table(page).getByRole("rowheader")).toHaveCount(30);
    await expect(totalOf(page)).toContainText("รวม พ.ย. 2569 (30 รายการ)");
    await expect(totalOf(page)).toContainText("฿242,700.00");
    await expect(chip(page, "ทั้งหมด")).toContainText("30");
    await expect(chip(page, "บันทึกเอง")).toContainText("9");
    await expect(chip(page, "ประจำ")).toContainText("3");
    await expect(chip(page, "ใบรับของ")).toContainText("12");
    await expect(chip(page, "อีเวนต์")).toContainText("4");
    await expect(chip(page, "ค่าแรง")).toContainText("2");

    // P-3: API order (incurredOn desc); the newest row first, the 1 พ.ย. recurring rows last.
    await expect(table(page).getByRole("rowheader").first()).toHaveText("ค่าแรง รอบ 16–30 พ.ย.");
    const rent = row(page, "ค่าเช่า");
    await expect(rent).toContainText("1 พ.ย.");
    await expect(rent).toContainText("ประจำ");
    await expect(rent).toContainText("฿25,000.00");
    const electric = row(page, "ค่าไฟ ต.ค.");
    await expect(electric).toContainText("8 พ.ย.");
    await expect(electric).toContainText("ค่าน้ำค่าไฟ");
    await expect(electric).toContainText("บันทึกเอง");
    await expect(electric).toContainText("฿15,600.00");
    await expect(row(page, "น้ำแข็ง 10 ถุง")).toContainText("ใบรับของ");
    await expect(row(page, "DJ คืนศุกร์")).toContainText("อีเวนต์");
    await expect(row(page, "ค่าแรง รอบ 1–15 พ.ย.")).toContainText("ค่าแรง");
    await page.screenshot({ path: `${PROOF}/AC1-expenses-list.png`, fullPage: true });

    await chip(page, "บันทึกเอง").click();
    await expect(chip(page, "บันทึกเอง")).toHaveAttribute("aria-pressed", "true");
    await expect(table(page).getByRole("rowheader")).toHaveCount(9);
  });
});

test.describe("AC 2–3 — record an expense", () => {
  test("J1: ค่าน้ำ พ.ย. ฿2,800 dated 30 พ.ย. (expenses·2, ·4, ·5)", async ({ page }) => {
    await openNovember(page);
    await page.getByRole("button", { name: "บันทึกค่าใช้จ่าย" }).first().click();
    const dialog = addDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("ซื้อของเข้าสต็อก → บันทึกที่ รับของ / ซื้อหน้าร้าน (จัดซื้อ) ไม่ใช่ที่นี่ — จะได้ไม่นับซ้ำ");
    await expect(dialog).toContainText("10 ธ.ค. 2569");

    await dialog.getByRole("button", { name: /หมวด/ }).click();
    await expect(page.getByRole("option")).toHaveText(["ค่าเช่า", "ค่าแรง", "ค่าน้ำค่าไฟ", "ค่านักดนตรี", "ค่าซ่อม", "อื่นๆ"]);
    await page.getByRole("option", { name: "ค่าน้ำค่าไฟ", exact: true }).click();
    await dialog.getByRole("textbox", { name: "จำนวนเงิน" }).fill("2800");
    await typeDate(page, dialog, "30112026");
    await expect(dialog).toContainText("30 พ.ย. 2569");
    await dialog.getByRole("textbox", { name: "รายการ / หมายเหตุ" }).fill("ค่าน้ำ พ.ย.");
    await page.screenshot({ path: `${PROOF}/AC2-expense-add.png` });
    await dialog.getByRole("button", { name: "บันทึก", exact: true }).click();

    await expect(page.getByText("บันทึกแล้ว · ค่าน้ำ พ.ย. ฿2,800.00")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    const posts = await writes(page, "POST", /\/api\/expenses$/);
    expect(posts).toHaveLength(1);
    expect(posts[0]?.body).toEqual({ categoryId: UTILITIES, amount: "2800.00", incurredOn: "2026-11-30", note: "ค่าน้ำ พ.ย." });
    await expect(row(page, "ค่าน้ำ พ.ย.")).toContainText("30 พ.ย.");
    await expect(table(page).getByRole("rowheader")).toHaveCount(31);
    await expect(totalOf(page)).toContainText("รวม พ.ย. 2569 (31 รายการ)");
    await expect(totalOf(page)).toContainText("฿245,500.00");
    await page.screenshot({ path: `${PROOF}/AC2-expense-saved.png`, fullPage: true });
  });

  test("amount 0 and no category: two field errors, nothing sent (expenses·3)", async ({ page }) => {
    await openNovember(page);
    await page.getByRole("button", { name: "บันทึกค่าใช้จ่าย" }).first().click();
    const dialog = addDialog(page);
    await dialog.getByRole("textbox", { name: "จำนวนเงิน" }).fill("0");
    await dialog.getByRole("button", { name: "บันทึก", exact: true }).click();
    await expect(dialog.getByRole("alert").filter({ hasText: "ยังบันทึกไม่ได้ — แก้ 2 จุด" })).toBeVisible();
    await expect(dialog).toContainText("ต้องมากกว่า 0");
    await expect(dialog).toContainText("เลือกหมวด");
    expect(await writes(page, "POST", /\/api\/expenses$/)).toHaveLength(0);
  });
});

test.describe("AC 4–5 — edit and delete a manual expense", () => {
  test("pencil opens the prefilled dialog and PATCHes the whole form; locked rows have no pencil", async ({ page }) => {
    await openNovember(page);
    for (const title of ["ค่าเช่า", "น้ำแข็ง 10 ถุง", "DJ คืนศุกร์", "ค่าแรง รอบ 1–15 พ.ย."]) {
      await expect(row(page, title)).toContainText("แก้ที่ต้นทาง");
      await expect(row(page, title).getByRole("button", { name: `แก้ไข ${title}` })).toHaveCount(0);
    }

    await row(page, "ค่าไฟ ต.ค.").getByRole("button", { name: "แก้ไข ค่าไฟ ต.ค." }).click();
    const dialog = editDialog(page);
    await expect(dialog.getByRole("button", { name: /หมวด/ })).toContainText("ค่าน้ำค่าไฟ");
    await expect(dialog.getByRole("textbox", { name: "จำนวนเงิน" })).toHaveValue(/^15,?600(\.00)?$/);
    await expect(dialog.getByRole("textbox", { name: "รายการ / หมายเหตุ" })).toHaveValue("ค่าไฟ ต.ค.");
    await expect(dialog).toContainText("8 พ.ย. 2569");
    await dialog.getByRole("textbox", { name: "จำนวนเงิน" }).fill("16000");
    await dialog.getByRole("button", { name: "บันทึก", exact: true }).click();

    await expect(dialog).toHaveCount(0);
    const patches = await writes(page, "PATCH", new RegExp(`/api/expenses/${ELECTRIC_OCT}$`));
    expect(patches).toHaveLength(1);
    expect(patches[0]?.body).toEqual({ categoryId: UTILITIES, amount: "16000.00", incurredOn: "2026-11-08", note: "ค่าไฟ ต.ค." });
    await expect(row(page, "ค่าไฟ ต.ค.")).toContainText("฿16,000.00");
  });

  test("ลบ → wrong PIN inline → right PIN: row gone (expenses·6–8)", async ({ page }) => {
    await openNovember(page);
    await row(page, "ค่าไฟ ต.ค.").getByRole("button", { name: "แก้ไข ค่าไฟ ต.ค." }).click();
    await editDialog(page).getByRole("button", { name: "ลบ", exact: true }).click();

    const confirm = page.getByRole("dialog", { name: "ลบค่าใช้จ่าย · ค่าไฟ ต.ค. ฿15,600.00?" });
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText("ลบได้เฉพาะรายการที่บันทึกเอง · หายจาก P&L พ.ย. 2569 · เก็บไว้ในประวัติการแก้ไข");
    await enterPin(confirm, "0000");
    await confirm.getByRole("button", { name: "ลบค่าใช้จ่าย", exact: true }).click();
    await expect(confirm.getByText("PIN ไม่ถูกต้อง — ลองอีกครั้ง")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC5-expense-pin-invalid.png` });

    await enterPin(confirm, "1234");
    await confirm.getByRole("button", { name: "ลบค่าใช้จ่าย", exact: true }).click();
    await expect(page.getByText("ลบค่าใช้จ่าย ค่าไฟ ต.ค. แล้ว")).toBeVisible();
    await expect(confirm).toHaveCount(0);
    await expect(row(page, "ค่าไฟ ต.ค.")).toHaveCount(0);
    await expect(totalOf(page)).toContainText("รวม พ.ย. 2569 (29 รายการ)");
    await expect(totalOf(page)).toContainText("฿227,100.00");
    const deletes = await writes(page, "DELETE", new RegExp(`/api/expenses/${ELECTRIC_OCT}$`));
    expect(deletes.map((entry) => entry.body)).toEqual([{ pin: "0000" }, { pin: "1234" }]);
    await page.screenshot({ path: `${PROOF}/AC5-expense-deleted.png`, fullPage: true });
  });
});

test.describe("AC 6 — empty month and load error", () => {
  test("empty month (expenses·9)", async ({ page }) => {
    await openExpenses(page);
    await control(page, { kind: "listMode", mode: "empty" });
    await pickMonth(page, "พ.ย. 2569");
    await expect(page.getByRole("heading", { name: "ยังไม่มีค่าใช้จ่ายเดือนนี้" })).toBeVisible();
    await expect(chip(page, "ทั้งหมด")).toContainText("0");
  });

  test("list fails → Alert + ลองอีกครั้ง (expenses·10)", async ({ page }) => {
    await openExpenses(page);
    await control(page, { kind: "listMode", mode: "error" });
    await pickMonth(page, "พ.ย. 2569");
    const alert = page.getByRole("alert").filter({ hasText: "โหลดค่าใช้จ่ายไม่สำเร็จ" });
    await expect(alert).toBeVisible();
    await control(page, { kind: "listMode", mode: null });
    await page.getByRole("button", { name: "ลองอีกครั้ง" }).click();
    await expect(table(page).getByRole("rowheader")).toHaveCount(30);
  });
});

test.describe("AC 11 — 1024 and 390", () => {
  test("1024: the table keeps its columns", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await openNovember(page);
    await expect(page.getByRole("radiogroup", { name: "หน้า" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC11-expenses-1024.png`, fullPage: true });
  });

  test("390: Select sub-nav, label left / amount right, add is a bottom sheet", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openNovember(page);
    await expect(page.getByRole("radiogroup", { name: "หน้า" })).toHaveCount(0);
    await expect(page.locator("main").getByRole("button", { name: /หน้า/ })).toBeVisible();
    expect(await page.locator("main").evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true);

    const electric = row(page, "ค่าไฟ ต.ค.");
    const title = await electric.getByRole("rowheader").boundingBox();
    const amount = await electric.getByText("฿15,600.00").boundingBox();
    expect(title && amount && amount.x > title.x + title.width / 2).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC11-expenses-390.png`, fullPage: true });

    await page.getByRole("button", { name: "บันทึกค่าใช้จ่าย" }).first().click();
    const sheet = await addDialog(page).boundingBox();
    expect(sheet).not.toBeNull();
    expect(Math.round((sheet?.y ?? 0) + (sheet?.height ?? 0))).toBeGreaterThanOrEqual(840);
    expect(sheet?.width ?? 0).toBeGreaterThanOrEqual(380);
    await page.screenshot({ path: `${PROOF}/AC11-expense-add-sheet-390.png` });
  });
});
