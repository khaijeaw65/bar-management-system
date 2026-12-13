import { expect, test, type Page } from "@playwright/test";

// BRIEF-107 AC 1–7 — จัดซื้อ tab, suppliers, PO list, PO editor and the send sheet on the MSW mocks (P-14).
// Mock state lives in the page: a test opens one purchasing page, sets its controls, then reaches the screen it
// checks through a tab (client navigation keeps the state).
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
const P = {
  charoenphol: id(1),
  changthong: id(2),
  market: id(3),
  makro: id(4),
  po9: id(11),
  po10: id(12),
  po11: id(13),
  po12: id(14),
  po13: id(15),
};
const JAMESON = "a0000000-0000-4000-8000-000000000001";
const GIN = "a0000000-0000-4000-8000-000000000002";
const SYRUP = "a0000000-0000-4000-8000-000000000003";
const UUID_RE = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PROOF = "../../.field-kit/proof";

// The purchasing mock controls are part of the build (P-14): assert they exist, so a missing one fails as an assertion.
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

/** Every GET of a purchasing list, in order (reports.spec.ts pattern). */
function captureGets(page: Page, path: string): string[] {
  const searches: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.endsWith(path)) searches.push(url.search);
  });
  return searches;
}

const stockTabs = (page: Page) => page.getByRole("tablist", { name: "สต็อก" });
const subTabs = (page: Page) => page.getByRole("tablist", { name: "จัดซื้อ" });
const suppliersTable = (page: Page) => page.getByRole("table", { name: "ผู้ขาย" });
const supplierRow = (page: Page, name: string) =>
  suppliersTable(page).getByRole("row").filter({ has: page.getByRole("rowheader", { name, exact: true }) });
const poTable = (page: Page) => page.getByRole("table", { name: "ใบสั่งซื้อ" });
const poRow = (page: Page, poNo: string) =>
  poTable(page).getByRole("row").filter({ has: page.getByRole("rowheader", { name: poNo, exact: true }) });
const chips = (page: Page) => page.getByRole("group", { name: "สถานะใบสั่งซื้อ" });
const drawer = (page: Page) => page.getByRole("dialog");

/** Opens a purchasing page, applies the controls, then moves to the target sub-tab by client navigation. */
async function purchasingAt(page: Page, target: "ใบสั่งซื้อ" | "ผู้ขาย", controls: PurchasingControl[] = []) {
  await page.goto(target === "ผู้ขาย" ? "/pos/stock/purchasing/orders" : "/pos/stock/purchasing/suppliers");
  await expect(subTabs(page)).toBeVisible();
  for (const value of controls) await control(page, value);
  await subTabs(page).getByRole("tab", { name: target }).click();
  await expect(page).toHaveURL(target === "ผู้ขาย" ? /\/purchasing\/suppliers$/ : /\/purchasing\/orders$/);
}

/** The suppliers page, loaded: the table is asserted so a missing screen fails here, not on a later click. */
async function openSuppliers(page: Page) {
  await page.goto("/pos/stock/purchasing/suppliers");
  await expect(suppliersTable(page)).toBeVisible();
}

async function openPo(page: Page, poNo: string, controls: PurchasingControl[] = []) {
  await purchasingAt(page, "ใบสั่งซื้อ", controls);
  await poRow(page, poNo).click();
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(`^${poNo} · `) })).toBeVisible();
}

async function pick(page: Page, label: string | RegExp, option: string) {
  await page.getByRole("button", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

test.describe("AC 1 — tab, sub-tabs, redirect, denied", () => {
  test("owner sees จัดซื้อ and its three sub-tabs", async ({ page }) => {
    await page.goto("/pos/stock");
    await expect(stockTabs(page).getByRole("tab")).toHaveText(["รายการสต็อก", "นับสต็อก / ของหาย", "จัดซื้อ"]);
    await stockTabs(page).getByRole("tab", { name: "จัดซื้อ" }).click();
    await expect(page).toHaveURL(/\/pos\/stock\/purchasing\/orders$/);
    await expect(stockTabs(page).getByRole("tab", { name: "จัดซื้อ" })).toHaveAttribute("aria-selected", "true");
    await expect(subTabs(page).getByRole("tab")).toHaveText(["ต้องสั่ง", "ใบสั่งซื้อ", "รับของ / ใบเสร็จ", "ผู้ขาย"]);
    await expect(subTabs(page).getByRole("tab", { name: "ใบสั่งซื้อ" })).toHaveAttribute("aria-selected", "true");
  });

  test("manager on /pos/stock/purchasing is redirected to the PO list", async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("pos-mock-role", "manager"));
    await page.goto("/pos/stock/purchasing");
    await expect(page).toHaveURL(/\/pos\/stock\/purchasing\/orders$/);
    await expect(poRow(page, "PO-0013")).toBeVisible();
  });

  test("staff gets the shared denied screen", async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("pos-mock-role", "staff"));
    await page.goto("/pos/stock/purchasing/orders");
    await expect(page.getByRole("heading", { name: "ไม่มีสิทธิ์" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC1-purchasing-denied.png` });
  });
});

test.describe("AC 2 — suppliers list states", () => {
  test("rows per P-3", async ({ page }) => {
    await openSuppliers(page);
    await expect(suppliersTable(page).getByRole("rowheader")).toHaveText([
      "เจริญผล ลิคเคอร์",
      "ช้างทอง ดิสทริบิวชั่น",
      "ตลาดสดหน้าซอย",
      "แม็คโคร สาขาลาดพร้าว",
    ]);
    const charoenphol = supplierRow(page, "เจริญผล ลิคเคอร์");
    await expect(charoenphol).toContainText("คุณเอ็ม");
    await expect(charoenphol).toContainText("LINE @charoenphol-sales");
    await expect(charoenphol).toContainText("เครดิต 30 วัน");
    await expect(supplierRow(page, "ช้างทอง ดิสทริบิวชั่น")).toContainText("เครดิต 7 วัน");
    const market = supplierRow(page, "ตลาดสดหน้าซอย");
    await expect(market).toContainText("—");
    await expect(market).toContainText("ไม่มี LINE");
    await expect(market).toContainText("เงินสด");
    await page.screenshot({ path: `${PROOF}/AC2-suppliers-list.png` });
  });

  test("delayed → skeleton", async ({ page }) => {
    await purchasingAt(page, "ผู้ขาย", [{ kind: "listMode", screen: "suppliers", mode: "delay" }]);
    await expect(page.getByLabel("กำลังโหลดผู้ขาย")).toBeVisible();
  });

  test("none → empty copy and เพิ่มผู้ขาย", async ({ page }) => {
    await purchasingAt(page, "ผู้ขาย", [{ kind: "listMode", screen: "suppliers", mode: "empty" }]);
    await expect(page.getByText("ยังไม่มีผู้ขาย", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "เพิ่มผู้ขาย" }).first()).toBeVisible();
  });

  test("500 → error and ลองอีกครั้ง reloads", async ({ page }) => {
    await purchasingAt(page, "ผู้ขาย", [{ kind: "listMode", screen: "suppliers", mode: "error" }]);
    const alert = page.getByRole("alert").filter({ hasText: "ลองอีกครั้ง" });
    await expect(alert).toBeVisible();
    await control(page, { kind: "listMode", screen: "suppliers", mode: null });
    await alert.getByRole("button", { name: "ลองอีกครั้ง" }).click();
    await expect(supplierRow(page, "เจริญผล ลิคเคอร์")).toBeVisible();
  });
});

test.describe("AC 3 — supplier drawer", () => {
  test("add: one POST with the P-3 body, drawer closes, Toast, row listed", async ({ page }) => {
    await openSuppliers(page);
    await page.getByRole("button", { name: "เพิ่มผู้ขาย" }).click();
    await expect(drawer(page)).toBeVisible();
    await expect(drawer(page).getByRole("textbox", { name: "เครดิต (วัน)" })).toHaveValue("30");
    await drawer(page).getByRole("textbox", { name: "ชื่อผู้ขาย" }).fill("ร้านน้ำแข็งเจ๊ใจ");
    await drawer(page).getByRole("textbox", { name: "ผู้ติดต่อ" }).fill("เจ๊ใจ");
    await page.screenshot({ path: `${PROOF}/AC3-supplier-drawer.png` });
    await drawer(page).getByRole("button", { name: "บันทึก", exact: true }).click();

    await expect(drawer(page)).toHaveCount(0);
    await expect(page.getByText("บันทึกผู้ขายแล้ว")).toBeVisible();
    await expect(supplierRow(page, "ร้านน้ำแข็งเจ๊ใจ")).toBeVisible();
    const posts = await writes(page, "POST", /\/api\/purchasing\/suppliers$/);
    expect(posts).toHaveLength(1);
    expect(posts[0]?.body).toEqual({ name: "ร้านน้ำแข็งเจ๊ใจ", contactName: "เจ๊ใจ", phone: null, lineId: null, creditDays: 30, note: null });
  });

  test("edit from the row icon: one PATCH with every field", async ({ page }) => {
    await openSuppliers(page);
    await page.getByRole("button", { name: "แก้ไข เจริญผล ลิคเคอร์" }).click();
    await expect(drawer(page).getByRole("textbox", { name: "ชื่อผู้ขาย" })).toHaveValue("เจริญผล ลิคเคอร์");
    await drawer(page).getByRole("textbox", { name: "เครดิต (วัน)" }).fill("45");
    await drawer(page).getByRole("button", { name: "บันทึก", exact: true }).click();

    await expect(drawer(page)).toHaveCount(0);
    await expect(supplierRow(page, "เจริญผล ลิคเคอร์")).toContainText("เครดิต 45 วัน");
    const patches = await writes(page, "PATCH", new RegExp(`/api/purchasing/suppliers/${P.charoenphol}$`));
    expect(patches).toHaveLength(1);
    expect(patches[0]?.body).toEqual({
      name: "เจริญผล ลิคเคอร์",
      contactName: "คุณเอ็ม",
      phone: null,
      lineId: "@charoenphol-sales",
      creditDays: 45,
      note: null,
    });
  });

  test("a row click opens the drawer too", async ({ page }) => {
    await openSuppliers(page);
    await supplierRow(page, "ช้างทอง ดิสทริบิวชั่น").click();
    await expect(drawer(page).getByRole("textbox", { name: "ชื่อผู้ขาย" })).toHaveValue("ช้างทอง ดิสทริบิวชั่น");
  });

  test("empty name: inline error, no request", async ({ page }) => {
    await openSuppliers(page);
    await page.getByRole("button", { name: "เพิ่มผู้ขาย" }).click();
    await drawer(page).getByRole("button", { name: "บันทึก", exact: true }).click();
    await expect(drawer(page).getByText("กรุณากรอกชื่อผู้ขาย")).toBeVisible();
    expect(await writes(page, "POST", /\/api\/purchasing\/suppliers$/)).toHaveLength(0);
  });

  test("name taken: inline error under the name, drawer kept (PG3)", async ({ page }) => {
    await openSuppliers(page);
    await control(page, { kind: "refuse", op: "supplier", code: "SUPPLIER_NAME_TAKEN" });
    await page.getByRole("button", { name: "เพิ่มผู้ขาย" }).click();
    await drawer(page).getByRole("textbox", { name: "ชื่อผู้ขาย" }).fill("ร้านใหม่");
    await drawer(page).getByRole("button", { name: "บันทึก", exact: true }).click();
    await expect(drawer(page).getByText("มีผู้ขายชื่อนี้แล้ว")).toBeVisible();
    await expect(drawer(page).getByRole("textbox", { name: "ชื่อผู้ขาย" })).toHaveValue("ร้านใหม่");
  });

  test("ปิดใช้งาน: confirm → archive POST, row gone", async ({ page }) => {
    await openSuppliers(page);
    await supplierRow(page, "ตลาดสดหน้าซอย").click();
    await drawer(page).getByRole("button", { name: "ปิดใช้งาน" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("ปิดใช้งาน ตลาดสดหน้าซอย?");
    await confirm.getByRole("button", { name: "ปิดใช้งาน" }).click();

    await expect(supplierRow(page, "ตลาดสดหน้าซอย")).toHaveCount(0);
    await expect(page.getByText("ปิดใช้งาน ตลาดสดหน้าซอย แล้ว")).toBeVisible();
    expect(await writes(page, "POST", new RegExp(`/api/purchasing/suppliers/${P.market}/archive$`))).toHaveLength(1);
  });
});

test.describe("AC 4 — PO list", () => {
  test("rows in API order per P-4", async ({ page }) => {
    await page.goto("/pos/stock/purchasing/orders");
    await expect(poTable(page).getByRole("rowheader")).toHaveText(["PO-0013", "PO-0012", "PO-0011", "PO-0010", "PO-0009"]);
    const po13 = poRow(page, "PO-0013");
    await expect(po13).toContainText("ช้างทอง ดิสทริบิวชั่น");
    await expect(po13).toContainText("ร่าง");
    await expect(po13).toContainText("Syrup");
    await expect(po13).toContainText("฿200.00");
    const po11 = poRow(page, "PO-0011");
    await expect(po11).toContainText("ส่งแล้ว");
    await expect(po11).toContainText(/ส่ง \d{1,2} /);
    await expect(po11).toContainText("Jameson · Gin");
    await expect(po11).toContainText("฿26,160.00");
    await expect(poRow(page, "PO-0010")).toContainText("รับแล้ว · ขาด");
    await expect(poRow(page, "PO-0010")).toContainText("฿17,760.00");
    await expect(poRow(page, "PO-0009")).toContainText("ยกเลิก");
    await expect(poRow(page, "PO-0012")).toContainText("฿9,360.00");
    await page.screenshot({ path: `${PROOF}/AC4-po-list.png` });
  });

  test("each chip queries its status; counts stay from the unfiltered page", async ({ page }) => {
    const gets = captureGets(page, "/api/purchasing/orders");
    await page.goto("/pos/stock/purchasing/orders");
    await expect(poRow(page, "PO-0013")).toBeVisible();
    const chip = (label: string) => chips(page).getByRole("button", { name: new RegExp(`^${label}`) });
    await expect(chip("ทั้งหมด")).toContainText("5");
    await expect(chip("ร่าง")).toContainText("2");
    await expect(chip("ส่งแล้ว")).toContainText("1");
    await expect(chip("รับไม่ครบ")).toContainText("1");
    await expect(chip("ยกเลิก")).toContainText("1");

    const cases: Array<[string, string]> = [
      ["ร่าง", "draft"],
      ["ส่งแล้ว", "sent"],
      ["รับแล้ว", "received"],
      ["รับไม่ครบ", "closed_short"],
      ["ยกเลิก", "cancelled"],
    ];
    for (const [label, status] of cases) {
      await chip(label).click();
      await expect(chip(label)).toHaveAttribute("aria-pressed", "true");
      await expect.poll(() => gets.some((search) => new URLSearchParams(search).get("status") === status)).toBe(true);
    }
    await chip("ร่าง").click();
    await expect(poTable(page).getByRole("rowheader")).toHaveText(["PO-0013", "PO-0012"]);
    await expect(chip("ทั้งหมด")).toContainText("5");
    await chip("ทั้งหมด").click();
    await expect(poTable(page).getByRole("rowheader")).toHaveCount(5);
  });

  test("delayed → skeleton", async ({ page }) => {
    await purchasingAt(page, "ใบสั่งซื้อ", [{ kind: "listMode", screen: "orders", mode: "delay" }]);
    await expect(page.getByLabel("กำลังโหลดใบสั่งซื้อ")).toBeVisible();
  });

  test("none → empty copy and สร้างใบสั่งซื้อ", async ({ page }) => {
    await purchasingAt(page, "ใบสั่งซื้อ", [{ kind: "listMode", screen: "orders", mode: "empty" }]);
    await expect(page.getByText("ยังไม่มีใบสั่งซื้อ", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "สร้างใบสั่งซื้อ" }).first()).toBeVisible();
  });

  test("500 → error and retry", async ({ page }) => {
    await purchasingAt(page, "ใบสั่งซื้อ", [{ kind: "listMode", screen: "orders", mode: "error" }]);
    const alert = page.getByRole("alert").filter({ hasText: "ลองอีกครั้ง" });
    await expect(alert).toBeVisible();
    await control(page, { kind: "listMode", screen: "orders", mode: null });
    await alert.getByRole("button", { name: "ลองอีกครั้ง" }).click();
    await expect(poRow(page, "PO-0013")).toBeVisible();
  });

  test("more pages → โหลดเพิ่ม sends the cursor", async ({ page }) => {
    const gets = captureGets(page, "/api/purchasing/orders");
    await purchasingAt(page, "ใบสั่งซื้อ", [{ kind: "pageSize", screen: "orders", value: 3 }]);
    await expect(poTable(page).getByRole("rowheader")).toHaveCount(3);
    await page.getByRole("button", { name: "โหลดเพิ่ม" }).click();
    await expect(poTable(page).getByRole("rowheader")).toHaveText(["PO-0013", "PO-0012", "PO-0011", "PO-0010", "PO-0009"]);
    await expect.poll(() => gets.some((search) => new URLSearchParams(search).has("cursor"))).toBe(true);
    await expect(page.getByRole("button", { name: "โหลดเพิ่ม" })).toHaveCount(0);
  });
});

test.describe("AC 5 — new PO", () => {
  async function newPo(page: Page) {
    await page.goto("/pos/stock/purchasing/orders");
    await expect(poTable(page)).toBeVisible();
    await page.getByRole("button", { name: "สร้างใบสั่งซื้อ" }).first().click();
    await expect(page).toHaveURL(/\/pos\/stock\/purchasing\/orders\/new$/);
  }

  test("supplier + Jameson ×1 + Gin ×2 → one POST, the new PO's URL, Toast", async ({ page }) => {
    await newPo(page);
    await pick(page, /^ผู้ขาย/, "เจริญผล ลิคเคอร์");
    await pick(page, /^เพิ่มรายการ/, "Jameson");
    await pick(page, /^เพิ่มรายการ/, "Gin");
    await expect(page.getByRole("textbox", { name: "จำนวน Jameson" })).toHaveValue("1");
    await expect(page.getByRole("textbox", { name: "ราคา Jameson" })).toHaveValue("1050.00");
    await expect(page.getByRole("textbox", { name: "ราคา Gin" })).toHaveValue("700.00");
    await page.getByRole("textbox", { name: "จำนวน Gin" }).fill("2");
    await page.screenshot({ path: `${PROOF}/AC5-po-editor.png` });
    await page.getByRole("button", { name: "บันทึกร่าง" }).click();

    await expect(page).toHaveURL(new RegExp(`/pos/stock/purchasing/orders/${UUID_RE}$`));
    await expect(page.getByText("บันทึกร่างแล้ว")).toBeVisible();
    const posts = await writes(page, "POST", /\/api\/purchasing\/orders$/);
    expect(posts).toHaveLength(1);
    expect(posts[0]?.body).toEqual({
      supplierId: P.charoenphol,
      note: null,
      lines: [
        { inventoryItemId: JAMESON, qtyPurchaseUnits: "1", expectedUnitCost: "1050.00" },
        { inventoryItemId: GIN, qtyPurchaseUnits: "2", expectedUnitCost: "700.00" },
      ],
    });
  });

  test("no supplier → เลือกผู้ขาย, no request", async ({ page }) => {
    await newPo(page);
    await pick(page, /^เพิ่มรายการ/, "Jameson");
    await page.getByRole("button", { name: "บันทึกร่าง" }).click();
    await expect(page.getByText("เลือกผู้ขาย", { exact: true })).toBeVisible();
    expect(await writes(page, "POST", /\/api\/purchasing\/orders$/)).toHaveLength(0);
  });

  test("no line → เพิ่มอย่างน้อย 1 รายการ, no request", async ({ page }) => {
    await newPo(page);
    await pick(page, /^ผู้ขาย/, "เจริญผล ลิคเคอร์");
    await page.getByRole("button", { name: "บันทึกร่าง" }).click();
    await expect(page.getByText("เพิ่มอย่างน้อย 1 รายการ")).toBeVisible();
    expect(await writes(page, "POST", /\/api\/purchasing\/orders$/)).toHaveLength(0);
  });

  test("qty 0 → inline มากกว่า 0 + Alert, no request", async ({ page }) => {
    await newPo(page);
    await pick(page, /^ผู้ขาย/, "เจริญผล ลิคเคอร์");
    await pick(page, /^เพิ่มรายการ/, "Jameson");
    await page.getByRole("textbox", { name: "จำนวน Jameson" }).fill("0");
    await page.getByRole("button", { name: "บันทึกร่าง" }).click();
    await expect(page.getByText("มากกว่า 0", { exact: true })).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "จำนวน Jameson ต้องมากกว่า 0 (หรือลบบรรทัดนี้)" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC5-po-invalid.png` });
    expect(await writes(page, "POST", /\/api\/purchasing\/orders$/)).toHaveLength(0);
  });
});

test.describe("AC 6 — edit, cancel, read-only", () => {
  test("edit a draft → one PATCH", async ({ page }) => {
    await openPo(page, "PO-0013");
    await page.getByRole("textbox", { name: "จำนวน Syrup" }).fill("3");
    await page.getByRole("button", { name: "บันทึกร่าง" }).click();
    await expect.poll(async () => (await writes(page, "PATCH", new RegExp(`/api/purchasing/orders/${P.po13}$`))).length).toBe(1);
    const [patch] = await writes(page, "PATCH", new RegExp(`/api/purchasing/orders/${P.po13}$`));
    expect(patch?.body).toEqual({
      supplierId: P.changthong,
      note: null,
      lines: [{ inventoryItemId: SYRUP, qtyPurchaseUnits: "3", expectedUnitCost: "100.00" }],
    });
  });

  test("ลบร่าง on a draft → confirm → cancel POST, list, Toast", async ({ page }) => {
    await openPo(page, "PO-0013");
    await page.getByRole("button", { name: "ลบร่าง" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("ยกเลิก PO-0013?");
    await confirm.getByRole("button", { name: "ยกเลิกใบสั่งซื้อ" }).click();
    await expect(page).toHaveURL(/\/pos\/stock\/purchasing\/orders$/);
    await expect(page.getByText("ยกเลิก PO-0013 แล้ว")).toBeVisible();
    expect(await writes(page, "POST", new RegExp(`/api/purchasing/orders/${P.po13}/cancel$`))).toHaveLength(1);
  });

  test("ยกเลิกใบสั่งซื้อ on a sent PO → same", async ({ page }) => {
    await openPo(page, "PO-0011");
    await page.getByRole("button", { name: "ยกเลิกใบสั่งซื้อ" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("ยกเลิก PO-0011?");
    await confirm.getByRole("button", { name: "ยกเลิกใบสั่งซื้อ" }).click();
    await expect(page).toHaveURL(/\/pos\/stock\/purchasing\/orders$/);
    await expect(page.getByText("ยกเลิก PO-0011 แล้ว")).toBeVisible();
    expect(await writes(page, "POST", new RegExp(`/api/purchasing/orders/${P.po11}/cancel$`))).toHaveLength(1);
  });

  for (const poNo of ["PO-0010", "PO-0009"]) {
    test(`${poNo} opens read-only with no actions but back`, async ({ page }) => {
      await openPo(page, poNo);
      await expect(page.getByRole("textbox", { name: "จำนวน Jameson" })).toBeDisabled();
      await expect(page.getByRole("textbox", { name: "ราคา Jameson" })).toBeDisabled();
      for (const name of ["บันทึกร่าง", "บันทึก", "ส่งใบสั่งซื้อ", "ลบร่าง", "ยกเลิกใบสั่งซื้อ", "เพิ่มรายการ"]) {
        await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
      }
      await expect(page.getByRole("link", { name: "รับของ" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "ย้อนกลับ" })).toBeVisible();
    });
  }
});

test.describe("AC 7 — send sheet", () => {
  test("send → copy → Toast with เลิกทำ → unsend", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openPo(page, "PO-0012");
    await page.getByRole("button", { name: "ส่งใบสั่งซื้อ" }).click();
    const sheet = page.getByRole("dialog", { name: "ส่ง PO-0012 ถึง เจริญผล ลิคเคอร์" });
    await expect(sheet).toBeVisible();
    const message = await sheet.getByRole("textbox").inputValue();
    expect(message).toContain("PO-0012");
    expect(message.startsWith("สวัสดีครับ คุณเอ็ม")).toBe(true);
    await expect(sheet).toContainText("คัดลอกแล้ววางในแชท LINE ของคุณเอ็ม (@charoenphol-sales)");
    await page.screenshot({ path: `${PROOF}/AC7-send-sheet.png` });
    expect(await writes(page, "POST", new RegExp(`/api/purchasing/orders/${P.po12}/send$`))).toHaveLength(1);

    await sheet.getByRole("button", { name: "คัดลอกข้อความ" }).click();
    await expect(sheet).toHaveCount(0);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(message);
    await expect(page.getByText("คัดลอกแล้ว · PO-0012 ส่งแล้ว")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: /^PO-0012 · / })).toBeVisible();
    await expect(page.getByRole("button", { name: "ยกเลิกใบสั่งซื้อ" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC7-sent-toast.png` });
    await page.getByRole("button", { name: "เลิกทำ" }).click();

    await expect.poll(async () => (await writes(page, "POST", new RegExp(`/api/purchasing/orders/${P.po12}/unsend$`))).length).toBe(1);
    await expect(page.getByText("PO-0012 กลับเป็นร่างแล้ว")).toBeVisible();
    await expect(page.getByRole("button", { name: "ลบร่าง" })).toBeVisible();
    expect(await writes(page, "POST", new RegExp(`/api/purchasing/orders/${P.po12}/send$`))).toHaveLength(1);
  });

  test("clipboard refused → text selected + fallback copy, sheet stays", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error("denied")), readText: () => Promise.reject(new Error("denied")) },
      });
    });
    await openPo(page, "PO-0012");
    await page.getByRole("button", { name: "ส่งใบสั่งซื้อ" }).click();
    const sheet = page.getByRole("dialog", { name: "ส่ง PO-0012 ถึง เจริญผล ลิคเคอร์" });
    const text = sheet.getByRole("textbox");
    const message = await text.inputValue();
    await sheet.getByRole("button", { name: "คัดลอกข้อความ" }).click();
    await expect(sheet.getByText("คัดลอกไม่ได้ — เลือกข้อความแล้วคัดลอกเอง")).toBeVisible();
    await expect(sheet).toBeVisible();
    const selection = await text.evaluate((node) => {
      const area = node as HTMLTextAreaElement;
      return { start: area.selectionStart, end: area.selectionEnd };
    });
    expect(selection).toEqual({ start: 0, end: message.length });
  });

  test("unsaved edits → send disabled with บันทึกก่อนส่ง", async ({ page }) => {
    await openPo(page, "PO-0012");
    await page.getByRole("textbox", { name: "จำนวน Jameson" }).fill("2");
    await expect(page.getByRole("button", { name: "ส่งใบสั่งซื้อ" })).toBeDisabled();
    await expect(page.getByText("บันทึกก่อนส่ง")).toBeVisible();
    expect(await writes(page, "POST", /\/send$/)).toHaveLength(0);
  });

  test("PO_NOT_OPEN → Toast, back to the list (PG1)", async ({ page }) => {
    await openPo(page, "PO-0012", [{ kind: "refuse", op: "send", code: "PO_NOT_OPEN" }]);
    await page.getByRole("button", { name: "ส่งใบสั่งซื้อ" }).click();
    await expect(page.getByText("ใบสั่งซื้อนี้ปิดแล้ว")).toBeVisible();
    await expect(page).toHaveURL(/\/pos\/stock\/purchasing\/orders$/);
    await expect(page.getByRole("dialog", { name: /^ส่ง PO-0012/ })).toHaveCount(0);
  });
});
