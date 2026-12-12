import { expect, test, type Page } from "@playwright/test";

// BRIEF-099 AC 3–11 — /pos/stock on the MSW mocks (P-13). Mock state lives in the page, so a test opens a page
// first and then reaches the next one through the rail or a row (client navigation keeps the mock state).
test.use({ viewport: { width: 1280, height: 1000 } });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

type StockControl =
  | { kind: "listDelay"; ms: number }
  | { kind: "listMode"; mode: "empty" | "error" | null }
  | { kind: "writeDelay"; ms: number }
  | { kind: "failNextItemWrite"; code: "INVENTORY_UNIT_IN_USE" | "INVENTORY_ITEM_ARCHIVED" };

// The stock mock controls are part of the build (P-13): assert they exist, so a missing one fails as an assertion.
async function expectStockMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { stock?: unknown } }).__posMock?.stock))
    .toBe("object");
}

async function control(page: Page, value: StockControl) {
  await expectStockMock(page);
  await page.evaluate(
    (arg) => (window as unknown as { __posMock: { stock: { control: (v: unknown) => void } } }).__posMock.stock.control(arg),
    value,
  );
}

async function writes(page: Page): Promise<WriteEntry[]> {
  await expectStockMock(page);
  return page.evaluate(() => (window as unknown as { __posMock: { stock: { writes: () => WriteEntry[] } } }).__posMock.stock.writes());
}

async function asRole(page: Page, role: "staff") {
  await page.addInitScript((value) => sessionStorage.setItem("pos-mock-role", value), role);
}

const rail = (page: Page) => page.getByRole("navigation", { name: "เมนูหลัก" });
const list = (page: Page) => page.getByRole("table", { name: "รายการสต็อก" });
const row = (page: Page, name: string) => list(page).getByRole("row").filter({ has: page.getByRole("rowheader", { name, exact: true }) });

async function openStock(page: Page) {
  await page.goto("/pos/stock");
  await expect(row(page, "Jameson")).toBeVisible();
}

async function openItem(page: Page, name: string) {
  await openStock(page);
  await list(page).getByRole("rowheader", { name, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("AC-3 owner and staff see สต็อก in the rail; staff gets the denied state on /pos/stock/new", async ({ page }) => {
  await page.goto("/pos/tables");
  await expect(rail(page).getByRole("link", { name: "สต็อก" })).toBeVisible();

  await asRole(page, "staff");
  await page.goto("/pos/tables");
  await expect(rail(page).getByRole("link", { name: "โต๊ะ" })).toBeVisible();
  await expect(rail(page).getByRole("link", { name: "สต็อก" })).toBeVisible();
  await page.goto("/pos/stock/new");
  await expect(page.getByRole("heading", { name: /ไม่มีสิทธิ์/ })).toBeVisible();
});

test("AC-4 the list shows stock in containers with a status word, C items without one", async ({ page }) => {
  await openStock(page);
  const names = list(page).getByRole("rowheader");
  await expect(names).toHaveText(["Gin", "Jameson", "Syrup", "ปีกไก่", "มะนาว"]);
  await expect(row(page, "Jameson")).toContainText("1 ขวด + 420 ml");
  await expect(row(page, "Jameson")).toContainText("ใกล้หมด");
  await expect(row(page, "Gin")).toContainText("0 ขวด");
  await expect(row(page, "Gin")).toContainText("หมด");
  await expect(row(page, "Syrup")).toContainText("450 ml");
  await expect(row(page, "Syrup")).toContainText("ปกติ");
  await expect(row(page, "ปีกไก่")).toContainText("40 ชิ้น");
  await expect(row(page, "ปีกไก่")).toContainText("ปกติ");
  await expect(row(page, "มะนาว")).toContainText("—");
  await expect(row(page, "มะนาว")).not.toContainText(/ปกติ|ใกล้หมด|หมด/);
});

test("AC-4 loading skeleton, empty state, and error with a working retry", async ({ page }) => {
  await page.goto("/pos/tables");
  await control(page, { kind: "listDelay", ms: 1500 });
  await rail(page).getByRole("link", { name: "สต็อก" }).click();
  await expect(page.getByLabel("กำลังโหลดรายการสต็อก")).toBeVisible();
  await expect(row(page, "Jameson")).toBeVisible();

  await control(page, { kind: "listDelay", ms: 0 });
  await control(page, { kind: "listMode", mode: "empty" });
  await rail(page).getByRole("link", { name: "เมนู" }).click();
  await expect(page).toHaveURL(/\/pos\/menu$/);
  await rail(page).getByRole("link", { name: "สต็อก" }).click();
  await expect(page.getByText("ยังไม่มีรายการสต็อก")).toBeVisible();

  await control(page, { kind: "listMode", mode: "error" });
  await rail(page).getByRole("link", { name: "เมนู" }).click();
  await expect(page).toHaveURL(/\/pos\/menu$/);
  await rail(page).getByRole("link", { name: "สต็อก" }).click();
  await expect(page.getByText("โหลดรายการสต็อกไม่สำเร็จ")).toBeVisible();
  await control(page, { kind: "listMode", mode: null });
  await page.getByRole("button", { name: "ลองอีกครั้ง" }).click();
  await expect(row(page, "Jameson")).toBeVisible();
});

test("AC-5 chips filter on the client with fixed counts; search trims and ignores case", async ({ page }) => {
  await openStock(page);
  const chips = page.getByRole("group", { name: "ตัวกรอง" });
  const lowChip = chips.getByRole("button", { name: /ใกล้หมด \/ หมด/ });
  await expect(lowChip).toContainText("2");
  await expect(chips.getByRole("button", { name: /ทั้งหมด/ })).toContainText("5");

  await lowChip.click();
  await expect(list(page).getByRole("rowheader")).toHaveText(["Gin", "Jameson"]);

  await chips.getByRole("button", { name: /C · ไม่นับ/ }).click();
  await expect(list(page).getByRole("rowheader")).toHaveText(["มะนาว"]);

  await chips.getByRole("button", { name: /ทั้งหมด/ }).click();
  await page.getByRole("searchbox", { name: "ค้นหารายการสต็อก" }).fill("  JAM ");
  await expect(list(page).getByRole("rowheader")).toHaveText(["Jameson"]);
  await expect(lowChip).toContainText("2");
  await expect(chips.getByRole("button", { name: /ทั้งหมด/ })).toContainText("5");

  await page.getByRole("searchbox", { name: "ค้นหารายการสต็อก" }).fill("zz");
  await expect(page.getByText("ไม่พบรายการที่ค้นหา")).toBeVisible();
});

test("AC-6 creating Bulleit Bourbon sends one keyed POST in base units and lands on the list", async ({ page }) => {
  await openStock(page);
  await page.getByRole("button", { name: "เพิ่มรายการ" }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/new$/);

  await page.getByRole("textbox", { name: "ชื่อรายการ" }).fill("Bulleit Bourbon");
  await page.getByText("A · นับแม่น", { exact: true }).click();
  await expect(page.getByRole("radio", { name: /A · นับแม่น/ })).toBeChecked();
  await page.getByRole("textbox", { name: "ชื่อภาชนะ" }).fill("ขวด");
  await page.getByRole("textbox", { name: "ขนาด" }).fill("700");
  await page.getByRole("textbox", { name: "จำนวนภาชนะ" }).fill("4");
  await page.getByRole("textbox", { name: "เศษที่เปิดแล้ว" }).fill("0");
  await page.getByRole("textbox", { name: "ต้นทุนต่อภาชนะ" }).fill("900.00");
  await page.getByRole("textbox", { name: "เตือนเมื่อเหลือ" }).fill("2");
  await page.getByRole("textbox", { name: "หน่วยที่ซื้อ" }).fill("ลัง");
  await page.getByRole("textbox", { name: "1 หน่วยซื้อ =" }).fill("6");
  await expect(page.getByRole("switch", { name: /ปิดขายอัตโนมัติเมื่อหมด/ })).toBeChecked();
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();

  await expect(page).toHaveURL(/\/pos\/stock$/);
  await expect(row(page, "Bulleit Bourbon")).toContainText("4 ขวด");
  await expect(row(page, "Bulleit Bourbon")).toContainText("ปกติ");
  await expect(page.getByText("บันทึกแล้ว")).toBeVisible();

  const posts = (await writes(page)).filter((entry) => entry.method === "POST" && entry.url.endsWith("/inventory/items"));
  expect(posts).toHaveLength(1);
  expect(posts[0]?.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
  expect(posts[0]?.body).toEqual({
    name: "Bulleit Bourbon",
    category: "A",
    unit: "ml",
    containerName: "ขวด",
    containerSize: "700",
    openingQty: "2800",
    openingUnitCost: "1.2857",
    lowStockThreshold: "1400",
    auto86Enabled: true,
    purchaseUnit: "ลัง",
    unitsPerPurchase: "4200",
  });
});

test("AC-7 invalid input shows inline errors and sends nothing; 409 marks the name; Save locks while pending", async ({ page }) => {
  await openStock(page);
  await page.getByRole("button", { name: "เพิ่มรายการ" }).click();
  const save = page.getByRole("button", { name: "บันทึก", exact: true });

  await save.click();
  await expect(page.getByText("กรุณากรอกชื่อรายการ")).toBeVisible();

  await page.getByRole("textbox", { name: "ชื่อรายการ" }).fill("Rum");
  await page.getByRole("textbox", { name: "ชื่อภาชนะ" }).fill("ขวด");
  await save.click();
  await expect(page.getByText("ต้องกรอกชื่อภาชนะพร้อมขนาด")).toBeVisible();

  await page.getByRole("textbox", { name: "ขนาด" }).fill("700");
  await page.getByRole("textbox", { name: "จำนวนภาชนะ" }).fill("2");
  await save.click();
  await expect(page.getByText("กรุณากรอกต้นทุนของยอดยกมา")).toBeVisible();
  expect((await writes(page)).filter((entry) => entry.method === "POST")).toHaveLength(0);

  await page.getByRole("textbox", { name: "ต้นทุนต่อภาชนะ" }).fill("500");
  await page.getByRole("textbox", { name: "ชื่อรายการ" }).fill("Jameson");
  await save.click();
  await expect(page.getByText("ชื่อนี้มีอยู่แล้ว")).toBeVisible();
  await expect(page).toHaveURL(/\/pos\/stock\/new$/);

  await control(page, { kind: "writeDelay", ms: 2000 });
  await page.getByRole("textbox", { name: "ชื่อรายการ" }).fill("Rum");
  await save.click();
  await expect(page.getByRole("button", { name: "กำลังบันทึก…" })).toBeDisabled();
  await expect(page).toHaveURL(/\/pos\/stock$/);
});

test("AC-8 editing Jameson shows containers, sends the whole form in base units", async ({ page }) => {
  await openItem(page, "Jameson");
  await expect(page.getByRole("textbox", { name: "ชื่อภาชนะ" })).toHaveValue("ขวด");
  await expect(page.getByRole("textbox", { name: "ขนาด" })).toHaveValue("700");
  await expect(page.getByRole("textbox", { name: "เตือนเมื่อเหลือ" })).toHaveValue("2");
  await expect(page.getByRole("textbox", { name: "1 หน่วยซื้อ =" })).toHaveValue("");
  await expect(page.getByRole("textbox", { name: "จำนวนภาชนะ" })).toHaveCount(0);

  await page.getByRole("textbox", { name: "เตือนเมื่อเหลือ" }).fill("1");
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(page).toHaveURL(/\/pos\/stock$/);
  await expect(page.getByText("บันทึกแล้ว")).toBeVisible();
  const patches = (await writes(page)).filter((entry) => entry.method === "PATCH");
  expect(patches).toHaveLength(1);
  expect(patches[0]?.body).toMatchObject({ name: "Jameson", unit: "ml", containerSize: "700", lowStockThreshold: "700" });
});

test("AC-8 a unit change refused with INVENTORY_UNIT_IN_USE locks the unit field and keeps the form", async ({ page }) => {
  await openItem(page, "Jameson");
  await control(page, { kind: "failNextItemWrite", code: "INVENTORY_UNIT_IN_USE" });
  await page.getByRole("button", { name: /หน่วยฐาน/ }).click();
  await page.getByRole("option", { name: "ชิ้น" }).click();
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(page.getByText("เปลี่ยนหน่วยไม่ได้ — ใช้อยู่ในสูตรเมนู")).toBeVisible();
  await expect(page.getByRole("button", { name: /หน่วยฐาน/ })).toBeDisabled();
  await expect(page).toHaveURL(/\/pos\/stock\/[0-9a-f-]{36}$/);
});

test("AC-8 an archived item on save toasts an error and returns to the list", async ({ page }) => {
  await openItem(page, "Jameson");
  await control(page, { kind: "failNextItemWrite", code: "INVENTORY_ITEM_ARCHIVED" });
  await page.getByRole("textbox", { name: "เตือนเมื่อเหลือ" }).fill("3");
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(page).toHaveURL(/\/pos\/stock$/);
  await expect(page.getByText("รายการนี้ถูกปิดใช้งานแล้ว")).toBeVisible();
});

test("AC-9 category C hides warning, auto-86 and opening fields", async ({ page }) => {
  await openStock(page);
  await page.getByRole("button", { name: "เพิ่มรายการ" }).click();
  await expect(page.getByRole("textbox", { name: "เตือนเมื่อเหลือ" })).toBeVisible();
  await page.getByText("C · ไม่นับ", { exact: true }).click();
  await expect(page.getByRole("radio", { name: /C · ไม่นับ/ })).toBeChecked();
  await expect(page.getByRole("textbox", { name: "เตือนเมื่อเหลือ" })).toHaveCount(0);
  await expect(page.getByRole("switch", { name: /ปิดขายอัตโนมัติเมื่อหมด/ })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "จำนวนภาชนะ" })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "ต้นทุนต่อภาชนะ" })).toHaveCount(0);
});

test("AC-10 archiving Syrup after the confirm removes the row", async ({ page }) => {
  await openItem(page, "Syrup");
  await page.getByRole("button", { name: "ปิดใช้งาน" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("ปิดใช้งาน Syrup?");
  await dialog.getByRole("button", { name: "ปิดใช้งาน" }).click();
  await expect(page).toHaveURL(/\/pos\/stock$/);
  await expect(row(page, "Jameson")).toBeVisible();
  await expect(list(page).getByRole("rowheader", { name: "Syrup", exact: true })).toHaveCount(0);
  await expect(page.getByText("ปิดใช้งานแล้ว", { exact: false }).first()).toBeVisible();
  expect((await writes(page)).filter((entry) => entry.url.endsWith("/archive"))).toHaveLength(1);
});

test("AC-11 leaving with unsaved changes asks first; อยู่ต่อ keeps the form", async ({ page }) => {
  await openItem(page, "Jameson");
  await page.getByRole("textbox", { name: "เตือนเมื่อเหลือ" }).fill("5");
  await rail(page).getByRole("link", { name: "เมนู" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("ยังไม่ได้บันทึก");
  await dialog.getByRole("button", { name: "อยู่ต่อ" }).click();
  await expect(page.getByRole("textbox", { name: "เตือนเมื่อเหลือ" })).toHaveValue("5");
  await expect(page).toHaveURL(/\/pos\/stock\/[0-9a-f-]{36}$/);
});
