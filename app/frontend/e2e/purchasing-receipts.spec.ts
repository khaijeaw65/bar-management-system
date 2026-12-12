import { expect, test, type Page } from "@playwright/test";

// BRIEF-107 AC 12–15 — receipts list, mark paid, cancel, and the 1024 / 390 sizes on the MSW mocks (P-14).
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

type PurchasingControl =
  | { kind: "listMode"; screen: "suppliers" | "orders" | "receipts"; mode: "delay" | "empty" | "error" | null }
  | { kind: "pageSize"; screen: "orders" | "receipts"; value: number }
  | { kind: "writeDelay"; ms: number }
  | { kind: "failOnce"; op: "receipt" | "send" | "markPaid"; value: "network" }
  | { kind: "refuse"; op: "supplier" | "send" | "receipt" | "cancelReceipt"; code: "SUPPLIER_NAME_TAKEN" | "PO_NOT_OPEN" | "RECEIPT_CANCEL_BLOCKED" }
  | { kind: "photoFail" };

const id = (n: number) => `b0000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const P = { po11: id(13), po12: id(14), rUnpaid: id(21), rCash: id(22), rOverdue: id(23), rPaid: id(24) };
const PROOF = "../../.field-kit/proof";
// receipt-canceller.service.ts:88 — the mock answers with the API's exact text.
const BLOCKED_MESSAGE = "มีใบรับที่ใหม่กว่าใช้รายการนี้แล้ว — ใช้การปรับสต็อกแทน";

function bangkokToday(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

const shortDate = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "UTC" });
const formatShortDate = (date: string) => shortDate.format(new Date(`${date}T00:00:00Z`));
/** DD MM YYYY typed into a DateField's segments (en-GB order). */
const segmentsOf = (date: string) => `${date.slice(8, 10)}${date.slice(5, 7)}${date.slice(0, 4)}`;

async function expectPurchasingMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { purchasing?: unknown } }).__posMock?.purchasing))
    .toBe("object");
}

async function control(page: Page, value: PurchasingControl) {
  await expectPurchasingMock(page);
  await page.evaluate(
    (arg) => (window as unknown as { __posMock: { purchasing: { control: (v: unknown) => void } } }).__posMock.purchasing.control(arg),
    value,
  );
}

async function writes(page: Page, method: string, path: RegExp): Promise<WriteEntry[]> {
  await expectPurchasingMock(page);
  const all = await page.evaluate(() =>
    (window as unknown as { __posMock: { purchasing: { writes: () => WriteEntry[] } } }).__posMock.purchasing.writes(),
  );
  return all.filter((entry) => entry.method === method && path.test(new URL(entry.url).pathname));
}

function captureGets(page: Page, path: string): string[] {
  const searches: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.endsWith(path)) searches.push(url.search);
  });
  return searches;
}

const subTabs = (page: Page) => page.getByRole("tablist", { name: "จัดซื้อ" });
const table = (page: Page) => page.getByRole("table", { name: "ใบรับของ" });
const row = (page: Page, text: string) => table(page).getByRole("row").filter({ hasText: text });
const chip = (page: Page, label: string) => page.getByRole("group", { name: "สถานะการจ่าย" }).getByRole("button", { name: new RegExp(`^${label}`) });

/** Opens the PO list, applies the controls, then the รับของ / ใบเสร็จ sub-tab (client navigation keeps the state). */
async function receiptsWith(page: Page, controls: PurchasingControl[] = []) {
  await page.goto("/pos/stock/purchasing/orders");
  await expect(subTabs(page)).toBeVisible();
  for (const value of controls) await control(page, value);
  await subTabs(page).getByRole("tab", { name: "รับของ / ใบเสร็จ" }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/purchasing\/receipts$/);
}

/** The receipts page, loaded: the table is asserted so a missing screen fails here, not on a later click. */
async function openReceipts(page: Page) {
  await page.goto("/pos/stock/purchasing/receipts");
  await expect(table(page)).toBeVisible();
}

async function noHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
}

/** At 390 the shared POS top bar is wider than the phone (outside this brief): check the screen's own content fits. */
async function contentFits(page: Page) {
  expect(await page.locator("main").evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true);
}

test.describe("AC 12 — receipts list", () => {
  test("rows per P-11", async ({ page }) => {
    const today = bangkokToday();
    await openReceipts(page);
    await expect(table(page).getByRole("row")).toHaveCount(5);
    const unpaid = row(page, "PO-0010");
    await expect(unpaid).toContainText("เจริญผล ลิคเคอร์");
    await expect(unpaid).toContainText("฿17,760.00");
    await expect(unpaid).toContainText("ค้างจ่าย");
    await expect(unpaid).toContainText(`ครบกำหนด ${formatShortDate(addDays(today, 30))}`);
    await expect(unpaid.getByRole("button", { name: "จ่ายแล้ว" })).toBeVisible();
    const cash = row(page, "แม็คโคร สาขาลาดพร้าว");
    await expect(cash).toContainText("ซื้อหน้าร้าน");
    await expect(cash).toContainText("฿720.00");
    await expect(cash).toContainText("จ่ายแล้ว");
    await expect(cash).toContainText("เงินสด ·");
    await expect(cash.getByRole("button", { name: "จ่ายแล้ว" })).toHaveCount(0);
    const overdue = row(page, "ช้างทอง ดิสทริบิวชั่น");
    await expect(overdue).toContainText("เลยกำหนด 7 วัน");
    await expect(overdue).toContainText(`ครบกำหนด ${formatShortDate(addDays(today, -7))}`);
    const paid = row(page, "ตลาดสดหน้าซอย");
    await expect(paid).toContainText("โอน / PromptPay ·");
    await expect(page.getByRole("button", { name: "ยกเลิกใบรับ PO-0010" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC12-receipts-all.png` });
  });

  test("chips query per AC 12; เลยกำหนด follows every paid=false page and keeps overdue rows", async ({ page }) => {
    const gets = captureGets(page, "/api/purchasing/receipts");
    await receiptsWith(page, [{ kind: "pageSize", screen: "receipts", value: 1 }]);
    await expect(chip(page, "ทั้งหมด")).toContainText("4");
    await expect(chip(page, "ค้างจ่าย")).toContainText("2");
    await expect(chip(page, "เลยกำหนด")).toContainText("1");
    expect(new URLSearchParams(gets[0]).has("paid")).toBe(false);

    await chip(page, "ค้างจ่าย").click();
    await expect.poll(() => gets.some((search) => new URLSearchParams(search).get("paid") === "false")).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC12-receipts-unpaid.png` });

    const before = gets.length;
    await chip(page, "เลยกำหนด").click();
    await expect(chip(page, "เลยกำหนด")).toHaveAttribute("aria-pressed", "true");
    await expect(table(page).getByRole("row")).toHaveCount(2);
    await expect(row(page, "ช้างทอง ดิสทริบิวชั่น")).toContainText("เลยกำหนด 7 วัน");
    await expect(page.getByRole("button", { name: "โหลดเพิ่ม" })).toHaveCount(0);
    const overdueGets = gets.slice(before).map((search) => new URLSearchParams(search));
    expect(overdueGets.every((params) => params.get("paid") === "false")).toBe(true);
    expect(overdueGets.some((params) => params.has("cursor"))).toBe(true);
    expect(overdueGets[0]?.get("limit")).toBe("100");

    await chip(page, "จ่ายแล้ว").click();
    await expect.poll(() => gets.some((search) => new URLSearchParams(search).get("paid") === "true")).toBe(true);
    await expect(chip(page, "ทั้งหมด")).toContainText("4");
  });

  test("delayed → skeleton", async ({ page }) => {
    await receiptsWith(page, [{ kind: "listMode", screen: "receipts", mode: "delay" }]);
    await expect(page.getByLabel("กำลังโหลดใบรับของ")).toBeVisible();
  });

  test("none → empty copy and ซื้อหน้าร้าน", async ({ page }) => {
    await receiptsWith(page, [{ kind: "listMode", screen: "receipts", mode: "empty" }]);
    await expect(page.getByText("ยังไม่มีใบรับของ", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "ซื้อหน้าร้าน" }).first()).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC12-receipts-empty.png` });
  });

  test("500 → error and retry", async ({ page }) => {
    await receiptsWith(page, [{ kind: "listMode", screen: "receipts", mode: "error" }]);
    const alert = page.getByRole("alert").filter({ hasText: "ลองอีกครั้ง" });
    await expect(alert).toBeVisible();
    await control(page, { kind: "listMode", screen: "receipts", mode: null });
    await alert.getByRole("button", { name: "ลองอีกครั้ง" }).click();
    await expect(row(page, "PO-0010")).toBeVisible();
  });

  test("more pages → โหลดเพิ่ม sends the cursor", async ({ page }) => {
    const gets = captureGets(page, "/api/purchasing/receipts");
    await receiptsWith(page, [{ kind: "pageSize", screen: "receipts", value: 3 }]);
    await expect(table(page).getByRole("row")).toHaveCount(4);
    await page.getByRole("button", { name: "โหลดเพิ่ม" }).click();
    await expect(table(page).getByRole("row")).toHaveCount(5);
    await expect.poll(() => gets.some((search) => new URLSearchParams(search).has("cursor"))).toBe(true);
  });

  test("?new=<id> highlights that row", async ({ page }) => {
    await page.goto(`/pos/stock/purchasing/receipts?new=${P.rCash}`);
    const fresh = row(page, "แม็คโคร สาขาลาดพร้าว");
    await expect(fresh).toHaveAttribute("aria-current", "true");
    await expect(fresh).toHaveClass(/bg-accent-soft/);
    await expect(row(page, "PO-0010")).not.toHaveAttribute("aria-current", "true");
  });
});

test.describe("AC 13 — mark paid", () => {
  test("today → body {}", async ({ page }) => {
    await openReceipts(page);
    await row(page, "PO-0010").getByRole("button", { name: "จ่ายแล้ว" }).click();
    const dialog = page.getByRole("dialog", { name: "บันทึกจ่ายเงิน" });
    await expect(dialog).toContainText("PO-0010 · เจริญผล ลิคเคอร์ · ฿17,760.00 · ค้างจ่าย");
    await expect(dialog).toContainText("วิธีจ่ายตามใบรับ: โอน / PromptPay — แก้ไม่ได้");
    await expect(dialog.getByRole("group", { name: "วันที่จ่าย" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC13-mark-paid.png` });
    await dialog.getByRole("button", { name: "บันทึกจ่ายแล้ว" }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("บันทึกจ่ายแล้ว · PO-0010")).toBeVisible();
    await expect(row(page, "PO-0010").getByRole("button", { name: "จ่ายแล้ว" })).toHaveCount(0);
    await expect(row(page, "PO-0010")).toContainText("โอน / PromptPay ·");
    const posts = await writes(page, "POST", new RegExp(`/api/purchasing/receipts/${P.rUnpaid}/mark-paid$`));
    expect(posts).toHaveLength(1);
    expect(posts[0]?.body).toEqual({});
  });

  test("an earlier date → body { paidAt }", async ({ page }) => {
    const yesterday = addDays(bangkokToday(), -1);
    await openReceipts(page);
    await row(page, "ช้างทอง ดิสทริบิวชั่น").getByRole("button", { name: "จ่ายแล้ว" }).click();
    const dialog = page.getByRole("dialog", { name: "บันทึกจ่ายเงิน" });
    await dialog.getByRole("group", { name: "วันที่จ่าย" }).getByRole("spinbutton").first().click();
    await page.keyboard.type(segmentsOf(yesterday));
    await dialog.getByRole("button", { name: "บันทึกจ่ายแล้ว" }).click();
    await expect(dialog).toHaveCount(0);
    const posts = await writes(page, "POST", new RegExp(`/api/purchasing/receipts/${P.rOverdue}/mark-paid$`));
    expect(posts).toHaveLength(1);
    expect(posts[0]?.body).toEqual({ paidAt: `${yesterday}T12:00:00+07:00` });
  });

  test("a future date is refused", async ({ page }) => {
    const tomorrow = addDays(bangkokToday(), 1);
    await openReceipts(page);
    await row(page, "PO-0010").getByRole("button", { name: "จ่ายแล้ว" }).click();
    const dialog = page.getByRole("dialog", { name: "บันทึกจ่ายเงิน" });
    await dialog.getByRole("group", { name: "วันที่จ่าย" }).getByRole("spinbutton").first().click();
    await page.keyboard.type(segmentsOf(tomorrow));
    await expect(dialog.getByRole("button", { name: "บันทึกจ่ายแล้ว" })).toBeDisabled();
    expect(await writes(page, "POST", /\/mark-paid$/)).toHaveLength(0);
  });
});

test.describe("AC 14 — cancel a receipt", () => {
  test("confirm → POST, row stays with ยกเลิก, Toast (PG4)", async ({ page }) => {
    await openReceipts(page);
    await page.getByRole("button", { name: "ยกเลิกใบรับ PO-0010" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("ยกเลิกใบรับ PO-0010?");
    await expect(confirm).toContainText("เจริญผล ลิคเคอร์ · ฿17,760.00 · รับ");
    await page.screenshot({ path: `${PROOF}/AC14-cancel-confirm.png` });
    await confirm.getByRole("button", { name: "ยกเลิกใบรับ" }).click();

    await expect(page.getByText("ยกเลิกใบรับ PO-0010 แล้ว")).toBeVisible();
    await expect(row(page, "PO-0010")).toContainText("ยกเลิก");
    await expect(page.getByRole("button", { name: "ยกเลิกใบรับ PO-0010" })).toHaveCount(0);
    await expect(row(page, "PO-0010").getByRole("button", { name: "จ่ายแล้ว" })).toHaveCount(0);
    expect(await writes(page, "POST", new RegExp(`/api/purchasing/receipts/${P.rUnpaid}/cancel$`))).toHaveLength(1);
    await page.screenshot({ path: `${PROOF}/AC14-cancelled-row.png` });
  });

  test("RECEIPT_CANCEL_BLOCKED → blocked dialog with the API message and the stock-adjust link", async ({ page }) => {
    await openReceipts(page);
    await control(page, { kind: "refuse", op: "cancelReceipt", code: "RECEIPT_CANCEL_BLOCKED" });
    await page.getByRole("button", { name: "ยกเลิกใบรับ PO-0010" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "ยกเลิกใบรับ" }).click();
    const blocked = page.getByRole("alertdialog").filter({ hasText: "ยกเลิกใบรับ PO-0010 ไม่ได้" });
    await expect(blocked).toContainText(BLOCKED_MESSAGE);
    await expect(blocked.getByRole("button", { name: "ปิด" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC14-cancel-blocked.png` });
    await blocked.getByRole("button", { name: "ไปที่ปรับยอดสต็อก" }).click();
    await expect(page).toHaveURL(/\/pos\/stock\/loss$/);
  });
});

test.describe("AC 15 — sizes", () => {
  test("1024 × 768: PO list, editor, receipts, suppliers fit with names truncated", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto("/pos/stock/purchasing/orders");
    const po11 = page.getByRole("table", { name: "ใบสั่งซื้อ" }).getByRole("row").filter({ hasText: "PO-0011" });
    await expect(po11.locator(".truncate").filter({ hasText: "Jameson · Gin" })).toBeVisible();
    await noHorizontalScroll(page);
    await page.screenshot({ path: `${PROOF}/AC15-po-list-1024.png` });

    await po11.click();
    await expect(page.getByRole("heading", { level: 1, name: /^PO-0011 · / })).toBeVisible();
    await noHorizontalScroll(page);
    await page.screenshot({ path: `${PROOF}/AC15-po-editor-1024.png` });

    await openReceipts(page);
    await expect(row(page, "PO-0010").locator(".truncate").filter({ hasText: "เจริญผล ลิคเคอร์" })).toBeVisible();
    await noHorizontalScroll(page);
    await page.screenshot({ path: `${PROOF}/AC15-receipts-1024.png` });

    await page.goto("/pos/stock/purchasing/suppliers");
    const suppliers = page.getByRole("table", { name: "ผู้ขาย" });
    await expect(suppliers.locator(".truncate").filter({ hasText: "เจริญผล ลิคเคอร์" })).toBeVisible();
    await noHorizontalScroll(page);
    await page.screenshot({ path: `${PROOF}/AC15-suppliers-1024.png` });

    await page.goto(`/pos/stock/purchasing/orders/${P.po11}/receive`);
    await expect(page.getByRole("heading", { level: 1, name: "รับของ · PO-0011" })).toBeVisible();
    await noHorizontalScroll(page);
    await page.screenshot({ path: `${PROOF}/AC15-receive-1024.png` });
  });

  test("390 × 844: send sheet is a full-width bottom sheet; receive and cash buy are one column of cards", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/pos/stock/purchasing/orders/${P.po12}`);
    await expect(page.getByRole("heading", { level: 1, name: /^PO-0012 · / })).toBeVisible();
    await page.getByRole("button", { name: "ส่งใบสั่งซื้อ" }).click();
    const sheet = page.getByRole("dialog", { name: /^ส่ง PO-0012/ });
    await expect(sheet).toBeVisible();
    const box = await sheet.boundingBox();
    expect(box?.width).toBe(390);
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(844);
    await page.screenshot({ path: `${PROOF}/AC15-send-sheet-390.png` });

    await page.goto(`/pos/stock/purchasing/orders/${P.po11}/receive`);
    const lines = page.getByRole("list", { name: "รายการรับของ" });
    await expect(lines.getByRole("listitem")).toHaveCount(2);
    const firstLine = await lines.getByRole("listitem").first().boundingBox();
    const secondLine = await lines.getByRole("listitem").nth(1).boundingBox();
    const payment = await page.getByRole("region", { name: "การจ่ายเงิน" }).boundingBox();
    expect((secondLine?.y ?? 0) > (firstLine?.y ?? 0)).toBe(true);
    expect((payment?.y ?? 0) >= (secondLine?.y ?? 0) + (secondLine?.height ?? 0)).toBe(true);
    await contentFits(page);
    await page.screenshot({ path: `${PROOF}/AC15-receive-390.png`, fullPage: true });

    await page.goto("/pos/stock/purchasing/receipts/cash-buy");
    await expect(page.getByRole("heading", { level: 1, name: "ซื้อหน้าร้าน" })).toBeVisible();
    const cashLine = await page.getByRole("list", { name: "รายการรับของ" }).getByRole("listitem").first().boundingBox();
    const cashPayment = await page.getByRole("region", { name: "การจ่ายเงิน" }).boundingBox();
    expect((cashPayment?.y ?? 0) >= (cashLine?.y ?? 0) + (cashLine?.height ?? 0)).toBe(true);
    await contentFits(page);
    await page.screenshot({ path: `${PROOF}/AC15-cash-buy-390.png`, fullPage: true });
  });
});
