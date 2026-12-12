import { expect, test, type Page } from "@playwright/test";

// BRIEF-107 AC 8–11 — receive a PO, the receipt photo, and a cash buy on the MSW mocks (P-14).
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
const P = { charoenphol: id(1), makro: id(4), po11: id(13) };
const JAMESON = "a0000000-0000-4000-8000-000000000001";
const WINGS = "a0000000-0000-4000-8000-000000000005";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UUID_RE = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PROOF = "../../.field-kit/proof";
const RECEIPTS = /\/api\/purchasing\/receipts$/;

// "Today" = the calendar date in Asia/Bangkok (no DST) — the app's bangkokToday, not the venue cutoff.
function bangkokToday(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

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

const lines = (page: Page) => page.getByRole("list", { name: "รายการรับของ" });
const line = (page: Page, name: string) => lines(page).getByRole("listitem").filter({ hasText: name });
const payStatus = (page: Page) => page.getByRole("radiogroup", { name: "สถานะการจ่าย" });
const payMethod = (page: Page) => page.getByRole("radiogroup", { name: "วิธีจ่าย" });
const formAlert = (page: Page) => page.getByRole("alert").filter({ hasText: /ยังบันทึกไม่ได้ — แก้ \d+ จุด/ });

async function pick(page: Page, label: string | RegExp, option: string) {
  await page.getByRole("button", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

/** PO list → PO-0011 → รับของ, with the controls set on the list first. */
async function receivePo11(page: Page, controls: PurchasingControl[] = []) {
  await page.goto("/pos/stock/purchasing/orders");
  await expect(page.getByRole("table", { name: "ใบสั่งซื้อ" })).toBeVisible();
  for (const value of controls) await control(page, value);
  await page.getByRole("table", { name: "ใบสั่งซื้อ" }).getByRole("rowheader", { name: "PO-0011", exact: true }).click();
  await page.getByRole("link", { name: "รับของ" }).click();
  await expect(page).toHaveURL(new RegExp(`/pos/stock/purchasing/orders/${P.po11}/receive$`));
  await expect(page.getByRole("heading", { level: 1, name: "รับของ · PO-0011" })).toBeVisible();
}

/** Receipts → ซื้อหน้าร้าน, with the controls set on the receipts list first. */
async function cashBuy(page: Page, controls: PurchasingControl[] = []) {
  await page.goto("/pos/stock/purchasing/receipts");
  await expect(page.getByRole("table", { name: "ใบรับของ" })).toBeVisible();
  for (const value of controls) await control(page, value);
  // exact: each cash-buy row's cancel icon is named "ยกเลิกใบรับ ซื้อหน้าร้าน {date}" (P-11).
  await page.getByRole("button", { name: "ซื้อหน้าร้าน", exact: true }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/purchasing\/receipts\/cash-buy$/);
  await expect(page.getByRole("heading", { level: 1, name: "ซื้อหน้าร้าน" })).toBeVisible();
}

async function clearDue(page: Page) {
  const segments = page.getByRole("group", { name: "ครบกำหนดจ่าย" }).getByRole("spinbutton");
  for (let index = 0; index < 3; index += 1) {
    await segments.nth(index).click();
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
  }
}

test.describe("AC 8 — receive a sent PO", () => {
  test("defaults, delta and shortfall, then one POST with the P-8 body", async ({ page }) => {
    await receivePo11(page);
    await expect(page.getByRole("textbox", { name: "ได้รับ Jameson" })).toHaveValue("1");
    await expect(page.getByRole("textbox", { name: "ได้รับ Gin" })).toHaveValue("2");
    await expect(page.getByRole("textbox", { name: "ราคา Jameson" })).toHaveValue("9360.00");
    await expect(page.getByRole("textbox", { name: "ราคา Gin" })).toHaveValue("8400.00");
    await expect(line(page, "Jameson")).toContainText("1 ลัง");
    await expect(line(page, "Gin")).toContainText("2 ลัง");
    await expect(line(page, "Jameson")).toContainText("ครบ");
    await expect(line(page, "Gin")).toContainText("ครบ");
    await expect(payStatus(page).getByRole("radio", { name: "ยังไม่จ่าย" })).toBeChecked();
    await expect(payMethod(page).getByRole("radio", { name: "โอน / PromptPay" })).toBeChecked();
    await page.screenshot({ path: `${PROOF}/AC8-receive-default.png` });

    await page.getByRole("textbox", { name: "ราคา Jameson" }).fill("9480.00");
    await page.getByRole("textbox", { name: "ได้รับ Gin" }).fill("0");
    await expect(line(page, "Jameson")).toContainText("+฿120.00 จากราคาที่สั่ง");
    await expect(line(page, "Gin")).toContainText("ขาด 2 ลัง");
    await page.screenshot({ path: `${PROOF}/AC8-receive-shortfall.png` });
    await page.getByRole("button", { name: "บันทึกรับของ" }).click();

    await expect(page).toHaveURL(new RegExp(`/pos/stock/purchasing/receipts\\?new=${UUID_RE}$`));
    await expect(page.getByText("รับของแล้ว · PO-0011 ปิด · ขาด 1 รายการ")).toBeVisible();
    await expect(page.getByText("ค้างจ่าย ฿9,480.00 ครบกำหนด", { exact: false })).toBeVisible();
    const posts = await writes(page, "POST", RECEIPTS);
    expect(posts).toHaveLength(1);
    const body = posts[0]?.body ?? {};
    expect(String(body.clientKey)).toMatch(UUID);
    expect(body).toEqual({
      clientKey: body.clientKey,
      source: "po",
      poId: P.po11,
      supplierId: null,
      lines: [{ inventoryItemId: JAMESON, description: null, qtyPurchaseUnits: "1", lineTotal: "9480.00" }],
      paymentMethod: "transfer",
      paid: false,
      dueDate: addDays(bangkokToday(), 30),
      photoKey: null,
    });
    await page.screenshot({ path: `${PROOF}/AC8-receipts-after-receive.png` });
  });
});

test.describe("AC 9 — receive errors", () => {
  test("over-receive is a warning and still saves (PG2)", async ({ page }) => {
    await receivePo11(page);
    await page.getByRole("textbox", { name: "ได้รับ Jameson" }).fill("2");
    await expect(line(page, "Jameson")).toContainText("เกินที่สั่ง 1 ลัง");
    await page.getByRole("button", { name: "บันทึกรับของ" }).click();
    await expect(page).toHaveURL(/\/purchasing\/receipts\?new=/);
    const [post] = await writes(page, "POST", RECEIPTS);
    expect((post?.body?.lines as Array<Record<string, unknown>>)[0]?.qtyPurchaseUnits).toBe("2");
  });

  test("empty price → ใส่ราคา + Alert, no request", async ({ page }) => {
    await receivePo11(page);
    await page.getByRole("textbox", { name: "ราคา Jameson" }).fill("");
    await page.getByRole("button", { name: "บันทึกรับของ" }).click();
    await expect(line(page, "Jameson").getByText("ใส่ราคา")).toBeVisible();
    await expect(formAlert(page)).toContainText("ยังบันทึกไม่ได้ — แก้ 1 จุด");
    await page.screenshot({ path: `${PROOF}/AC9-receive-invalid.png` });
    expect(await writes(page, "POST", RECEIPTS)).toHaveLength(0);
  });

  test("ยังไม่จ่าย without a date → เลือกวันที่ + Alert, no request", async ({ page }) => {
    await receivePo11(page);
    await clearDue(page);
    await page.getByRole("button", { name: "บันทึกรับของ" }).click();
    await expect(page.getByText("เลือกวันที่", { exact: true })).toBeVisible();
    await expect(formAlert(page)).toBeVisible();
    expect(await writes(page, "POST", RECEIPTS)).toHaveLength(0);
  });

  test("every got 0 → ต้องได้รับอย่างน้อย 1 รายการ + Alert, no request", async ({ page }) => {
    await receivePo11(page);
    await page.getByRole("textbox", { name: "ได้รับ Jameson" }).fill("0");
    await page.getByRole("textbox", { name: "ได้รับ Gin" }).fill("0");
    await page.getByRole("button", { name: "บันทึกรับของ" }).click();
    await expect(page.getByText("ต้องได้รับอย่างน้อย 1 รายการ")).toBeVisible();
    await expect(formAlert(page)).toBeVisible();
    expect(await writes(page, "POST", RECEIPTS)).toHaveLength(0);
  });

  test("pending → กำลังบันทึก… locked", async ({ page }) => {
    await receivePo11(page, [{ kind: "writeDelay", ms: 800 }]);
    await page.getByRole("button", { name: "บันทึกรับของ" }).click();
    const pending = page.getByRole("button", { name: "กำลังบันทึก…" });
    await expect(pending).toBeVisible();
    await expect(pending).toBeDisabled();
    await expect(page.getByRole("textbox", { name: "ได้รับ Jameson" })).toBeDisabled();
    await page.screenshot({ path: `${PROOF}/AC9-receive-saving.png` });
    await expect(page).toHaveURL(/\/purchasing\/receipts\?new=/);
  });

  test("network failure → Toast, form kept, same clientKey on resubmit", async ({ page }) => {
    await receivePo11(page, [{ kind: "failOnce", op: "receipt", value: "network" }]);
    await page.getByRole("textbox", { name: "ราคา Jameson" }).fill("9480.00");
    await page.getByRole("button", { name: "บันทึกรับของ" }).click();
    await expect(page.getByText("บันทึกไม่สำเร็จ ลองอีกครั้ง")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "ราคา Jameson" })).toHaveValue("9480.00");
    await page.getByRole("button", { name: "บันทึกรับของ" }).click();
    await expect(page).toHaveURL(/\/purchasing\/receipts\?new=/);
    const posts = await writes(page, "POST", RECEIPTS);
    expect(posts).toHaveLength(2);
    expect(posts[1]?.body?.clientKey).toBe(posts[0]?.body?.clientKey);
  });

  test("PO_NOT_OPEN → Toast and back to the PO list (PG1)", async ({ page }) => {
    await receivePo11(page, [{ kind: "refuse", op: "receipt", code: "PO_NOT_OPEN" }]);
    await page.getByRole("button", { name: "บันทึกรับของ" }).click();
    await expect(page.getByText("ใบสั่งซื้อนี้ปิดแล้ว")).toBeVisible();
    await expect(page).toHaveURL(/\/pos\/stock\/purchasing\/orders$/);
  });
});

test.describe("AC 10 — receipt photo", () => {
  const file = { name: "receipt.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) };

  test("upload → presign POST → thumbnail; the body carries photoKey", async ({ page }) => {
    await receivePo11(page);
    const presign = page.waitForResponse(
      (response) => response.request().method() === "POST" && new URL(response.url()).pathname.endsWith("/api/purchasing/receipts/image-upload-url"),
    );
    await page.getByLabel("เลือกรูปใบเสร็จ").setInputFiles(file);
    const answer = await presign;
    expect(answer.request().postDataJSON()).toEqual({ contentType: "image/jpeg" });
    const key = ((await answer.json()) as { data: { key: string } }).data.key;
    await expect(page.getByRole("img", { name: "รูปใบเสร็จ" })).toBeVisible();
    await page.getByRole("button", { name: "บันทึกรับของ" }).click();
    await expect(page).toHaveURL(/\/purchasing\/receipts\?new=/);
    const [post] = await writes(page, "POST", RECEIPTS);
    expect(post?.body?.photoKey).toBe(key);
  });

  test("upload fails → error state, save sends photoKey null", async ({ page }) => {
    await cashBuy(page, [{ kind: "photoFail" }]);
    await pick(page, "รายการ บรรทัด 1", "ปีกไก่ · ชิ้น");
    await page.getByRole("textbox", { name: "จำนวน บรรทัด 1" }).fill("3");
    await page.getByRole("textbox", { name: "ราคารวม บรรทัด 1" }).fill("360.00");
    await page.getByLabel("เลือกรูปใบเสร็จ").setInputFiles(file);
    await expect(page.getByText("อัปโหลดรูปไม่สำเร็จ · บันทึกได้โดยไม่มีรูป")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC10-cash-photo-error.png` });
    await page.getByRole("button", { name: "บันทึกซื้อหน้าร้าน" }).click();
    await expect(page).toHaveURL(/\/purchasing\/receipts\?new=/);
    const [post] = await writes(page, "POST", RECEIPTS);
    expect(post?.body?.photoKey).toBeNull();
  });
});

test.describe("AC 11 — cash buy", () => {
  test("empty form (cash-buy ·1)", async ({ page }) => {
    await cashBuy(page);
    await expect(page.getByRole("button", { name: "รายการ บรรทัด 1" })).toBeVisible();
    await expect(payStatus(page).getByRole("radio", { name: "จ่ายแล้ว" })).toBeChecked();
    await expect(payMethod(page).getByRole("radio", { name: "เงินสด" })).toBeChecked();
    await expect(page.getByRole("button", { name: "บันทึกซื้อหน้าร้าน" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC11-cash-empty.png` });
  });

  test("Makro, wings 3 @ 360.00, ice 120.00 → one POST per AC 11", async ({ page }) => {
    await cashBuy(page);
    await pick(page, /^ร้าน \(ผู้ขาย\)/, "แม็คโคร สาขาลาดพร้าว");
    await pick(page, "รายการ บรรทัด 1", "ปีกไก่ · ชิ้น");
    await page.getByRole("textbox", { name: "จำนวน บรรทัด 1" }).fill("3");
    await page.getByRole("textbox", { name: "ราคารวม บรรทัด 1" }).fill("360.00");
    await page.getByRole("button", { name: "เพิ่มบรรทัด" }).click();
    await pick(page, "รายการ บรรทัด 2", "ค่าใช้จ่าย (ไม่นับสต็อก)");
    await page.getByRole("textbox", { name: "รายละเอียด บรรทัด 2" }).fill("น้ำแข็ง 2 ถุง");
    await page.getByRole("textbox", { name: "ราคารวม บรรทัด 2" }).fill("120.00");
    await page.screenshot({ path: `${PROOF}/AC11-cash-filled.png` });
    await page.getByRole("button", { name: "บันทึกซื้อหน้าร้าน" }).click();

    await expect(page).toHaveURL(new RegExp(`/pos/stock/purchasing/receipts\\?new=${UUID_RE}$`));
    await expect(page.getByText("บันทึกซื้อหน้าร้านแล้ว")).toBeVisible();
    const posts = await writes(page, "POST", RECEIPTS);
    expect(posts).toHaveLength(1);
    const body = posts[0]?.body ?? {};
    expect(String(body.clientKey)).toMatch(UUID);
    expect(body).toEqual({
      clientKey: body.clientKey,
      source: "cash_buy",
      poId: null,
      supplierId: P.makro,
      lines: [
        { inventoryItemId: WINGS, description: null, qtyPurchaseUnits: "3", lineTotal: "360.00" },
        { inventoryItemId: null, description: "น้ำแข็ง 2 ถุง", qtyPurchaseUnits: null, lineTotal: "120.00" },
      ],
      paymentMethod: "cash",
      paid: true,
      dueDate: null,
      photoKey: null,
    });
  });

  test("+ เพิ่มร้านใหม่ opens the supplier drawer with เครดิต 0 and selects the new shop", async ({ page }) => {
    await cashBuy(page);
    await pick(page, /^ร้าน \(ผู้ขาย\)/, "+ เพิ่มร้านใหม่");
    const drawer = page.getByRole("dialog");
    await expect(drawer.getByRole("textbox", { name: "เครดิต (วัน)" })).toHaveValue("0");
    await drawer.getByRole("textbox", { name: "ชื่อผู้ขาย" }).fill("ร้านน้ำแข็งเจ๊ใจ");
    await drawer.getByRole("button", { name: "บันทึก", exact: true }).click();
    await expect(drawer).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^ร้าน \(ผู้ขาย\)/ })).toContainText("ร้านน้ำแข็งเจ๊ใจ");
    const posts = await writes(page, "POST", /\/api\/purchasing\/suppliers$/);
    expect(posts).toHaveLength(1);
    expect(posts[0]?.body).toMatchObject({ name: "ร้านน้ำแข็งเจ๊ใจ", creditDays: 0 });
  });

  test("an expense without a price → ใส่ราคา + Alert, no request", async ({ page }) => {
    await cashBuy(page);
    await pick(page, "รายการ บรรทัด 1", "ค่าใช้จ่าย (ไม่นับสต็อก)");
    await page.getByRole("textbox", { name: "รายละเอียด บรรทัด 1" }).fill("น้ำแข็ง 2 ถุง");
    await page.getByRole("button", { name: "บันทึกซื้อหน้าร้าน" }).click();
    await expect(page.getByText("ใส่ราคา", { exact: true })).toBeVisible();
    await expect(formAlert(page)).toContainText("ยังบันทึกไม่ได้ — แก้ 1 จุด");
    await page.screenshot({ path: `${PROOF}/AC11-cash-invalid.png` });
    expect(await writes(page, "POST", RECEIPTS)).toHaveLength(0);
  });

  test("ยังไม่จ่าย needs a due date (P-8)", async ({ page }) => {
    await cashBuy(page);
    await pick(page, "รายการ บรรทัด 1", "ปีกไก่ · ชิ้น");
    await page.getByRole("textbox", { name: "จำนวน บรรทัด 1" }).fill("3");
    await page.getByRole("textbox", { name: "ราคารวม บรรทัด 1" }).fill("360.00");
    await payStatus(page).getByText("ยังไม่จ่าย", { exact: true }).click();
    await expect(page.getByRole("group", { name: "ครบกำหนดจ่าย" })).toBeVisible();
    await page.getByRole("button", { name: "บันทึกซื้อหน้าร้าน" }).click();
    await expect(page.getByText("เลือกวันที่", { exact: true })).toBeVisible();
    expect(await writes(page, "POST", RECEIPTS)).toHaveLength(0);
  });
});
