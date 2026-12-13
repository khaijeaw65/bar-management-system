import { expect, test, type Page } from "@playwright/test";

// BRIEF-113 AC 7–11 — ต้องสั่ง sub-tab, grouped reorder list, one-tap draft POs, default-supplier picker, responsive.
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

type PurchasingControl =
  | { kind: "listMode"; screen: "suppliers" | "orders" | "receipts" | "reorder"; mode: "delay" | "empty" | "error" | null }
  | { kind: "pageSize"; screen: "orders" | "receipts"; value: number }
  | { kind: "writeDelay"; ms: number }
  | { kind: "failOnce"; op: "receipt" | "send" | "markPaid" | "reorder" | "setSupplier"; value: "network" }
  | { kind: "refuse"; op: "supplier" | "send" | "receipt" | "cancelReceipt"; code: "SUPPLIER_NAME_TAKEN" | "PO_NOT_OPEN" | "RECEIPT_CANCEL_BLOCKED" }
  | { kind: "photoFail" };

const id = (n: number) => `b0000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const P = {
  charoenphol: id(1),
  changthong: id(2),
};
const JAMESON = "a0000000-0000-4000-8000-000000000001";
const GIN = "a0000000-0000-4000-8000-000000000002";
const SYRUP = "a0000000-0000-4000-8000-000000000003";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROOF = "../../.field-kit/proof";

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

const subTabs = (page: Page) => page.getByRole("tablist", { name: "จัดซื้อ" });
const groupCard = (page: Page, name: string) => page.locator(`section[aria-label="${name}"]`);

async function openReorderWith(page: Page, controls: PurchasingControl[] = []) {
  await page.goto("/pos/stock/purchasing/orders");
  await expect(subTabs(page)).toBeVisible();
  for (const value of controls) await control(page, value);
  await subTabs(page).getByRole("tab", { name: "ต้องสั่ง" }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/purchasing\/reorder$/);
}

async function pick(page: Page, label: string | RegExp, option: string) {
  await page.getByRole("button", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

// HeroUI v3 keeps the checkbox input under its label, so a click goes to the label (BRIEF-112 1ff5d93 precedent).
const toggleBox = (page: Page, name: string) =>
  page.locator("label").filter({ has: page.getByRole("checkbox", { name, exact: true }) }).click();

test.describe("AC 7 — sub-tabs, grouped reorder list, denied", () => {
  test("owner sees four sub-tabs and grouped reorder rows per P-8", async ({ page }) => {
    await page.goto("/pos/stock/purchasing/orders");
    await expect(subTabs(page).getByRole("tab")).toHaveText(["ต้องสั่ง", "ใบสั่งซื้อ", "รับของ / ใบเสร็จ", "ผู้ขาย"]);

    await subTabs(page).getByRole("tab", { name: "ต้องสั่ง" }).click();
    await expect(page).toHaveURL(/\/pos\/stock\/purchasing\/reorder$/);
    await expect(subTabs(page).getByRole("tab", { name: "ต้องสั่ง" })).toHaveAttribute("aria-selected", "true");

    const charoen = groupCard(page, "เจริญผล ลิคเคอร์");
    await expect(charoen).toBeVisible();
    await expect(charoen).toContainText("เครดิต 30 วัน · LINE คุณเอ็ม");
    await expect(charoen).toContainText("≈ ฿12,600.00");
    await expect(charoen).toContainText("Jameson");
    await expect(charoen).toContainText("ลัง = 12 ขวด");
    await expect(charoen).toContainText("1 ขวด + 420 ml");
    await expect(charoen).toContainText("ใกล้หมด");
    await expect(charoen).toContainText("ระบบ");
    await expect(charoen).toContainText("เตือนที่ 2 ขวด");
    await expect(charoen.getByRole("checkbox", { name: "สั่ง Jameson" })).toBeChecked();
    await expect(charoen.getByRole("textbox", { name: "จำนวนสั่ง Jameson" })).toHaveValue("1");

    const chang = groupCard(page, "ช้างทอง ดิสทริบิวชั่น");
    await expect(chang).toBeVisible();
    await expect(chang).toContainText("เครดิต 7 วัน · LINE คุณนก");
    await expect(chang).toContainText("≈ ฿0.10");
    await expect(chang).toContainText("Syrup");
    await expect(chang).toContainText("450 ml");
    await expect(chang).toContainText("ปกติ");
    await expect(chang).toContainText("พนักงานแจ้ง");
    await expect(chang).toContainText("ต้น");
    await expect(chang).toContainText("เหลือขวดเดียว");
    await expect(chang.getByRole("checkbox", { name: "สั่ง Syrup" })).toBeChecked();

    const unassigned = groupCard(page, "ยังไม่มีผู้ขายประจำ");
    await expect(unassigned).toBeVisible();
    await expect(unassigned).toContainText("ซื้อหน้าร้าน หรือ ตั้งผู้ขาย");
    await expect(unassigned).toContainText("≈ ฿1,400.00");
    await expect(unassigned).toContainText("Gin");
    await expect(unassigned).toContainText("0 ขวด");
    await expect(unassigned).toContainText("หมด");
    await expect(unassigned.getByRole("checkbox", { name: "สั่ง Gin" })).not.toBeChecked();
    await expect(unassigned.getByRole("checkbox", { name: "สั่ง Gin" })).toBeDisabled();

    await expect(page.getByRole("button", { name: "สร้างใบสั่งซื้อ 2 ใบ" })).toBeEnabled();
    await page.screenshot({ path: `${PROOF}/AC7-reorder-loaded.png` });
  });

  test("staff opening /pos/stock/purchasing/reorder sees ไม่มีสิทธิ์", async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("pos-mock-role", "staff"));
    await page.goto("/pos/stock/purchasing/reorder");
    await expect(page.getByRole("heading", { name: "ไม่มีสิทธิ์" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC7-reorder-denied.png` });
  });
});

test.describe("AC 8 — loading, empty, error + retry", () => {
  test("delayed reorder shows skeleton then loads", async ({ page }) => {
    await openReorderWith(page, [{ kind: "listMode", screen: "reorder", mode: "delay" }]);
    await expect(page.locator("[aria-busy='true']").first()).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC8-reorder-loading.png` });
    await expect(groupCard(page, "เจริญผล ลิคเคอร์")).toBeVisible();
  });

  test("empty reorder shows empty copy and hint", async ({ page }) => {
    await openReorderWith(page, [{ kind: "listMode", screen: "reorder", mode: "empty" }]);
    await expect(page.getByText("ไม่มีของต้องสั่ง")).toBeVisible();
    await expect(page.getByText(/ทุกรายการยังเหนือเกณฑ์เตือน/)).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC8-reorder-empty.png` });
  });

  test("error reorder shows alert and reloads on ลองอีกครั้ง", async ({ page }) => {
    await openReorderWith(page, [{ kind: "listMode", screen: "reorder", mode: "error" }]);
    await expect(page.getByText("โหลดรายการต้องสั่งไม่สำเร็จ")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC8-reorder-error.png` });
    await control(page, { kind: "listMode", screen: "reorder", mode: null });
    await page.getByRole("button", { name: "ลองอีกครั้ง" }).click();
    await expect(groupCard(page, "เจริญผล ลิคเคอร์")).toBeVisible();
  });
});

test.describe("AC 9 — edit qty, uncheck, create POs, validation, pending, retry key", () => {
  test("edits qty, toggles check, submits with Idempotency-Key, shows Toast and links to orders", async ({ page }) => {
    await page.goto("/pos/stock/purchasing/reorder");
    await expect(groupCard(page, "เจริญผล ลิคเคอร์")).toBeVisible();

    await page.getByRole("textbox", { name: "จำนวนสั่ง Jameson" }).fill("2");
    await expect(groupCard(page, "เจริญผล ลิคเคอร์")).toContainText("≈ ฿25,200.00");

    await toggleBox(page, "สั่ง Syrup");
    await expect(page.getByRole("button", { name: "สร้างใบสั่งซื้อ 1 ใบ" })).toBeVisible();

    await toggleBox(page, "สั่ง Syrup");
    await expect(page.getByRole("button", { name: "สร้างใบสั่งซื้อ 2 ใบ" })).toBeVisible();

    await page.getByRole("button", { name: "สร้างใบสั่งซื้อ 2 ใบ" }).click();

    await expect(page.getByText("สร้างร่างใบสั่งซื้อ 2 ใบ")).toBeVisible();
    await expect(groupCard(page, "เจริญผล ลิคเคอร์")).toHaveCount(0);
    await expect(groupCard(page, "ยังไม่มีผู้ขายประจำ")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC9-reorder-created.png` });

    const logged = await writes(page, "POST", /\/api\/purchasing\/reorder\/po$/);
    expect(logged).toHaveLength(1);
    expect(logged[0]?.idempotencyKey).toMatch(UUID_RE);
    expect(logged[0]?.body).toEqual({
      lines: [
        { inventoryItemId: JAMESON, qtyPurchaseUnits: "2", expectedUnitCost: "12600.00" },
        { inventoryItemId: SYRUP, qtyPurchaseUnits: "1", expectedUnitCost: "0.10" },
      ],
    });

    await page.getByRole("button", { name: "ดูใบสั่งซื้อ" }).click();
    await expect(page).toHaveURL(/\/pos\/stock\/purchasing\/orders$/);
  });

  test("qty 0 shows inline มากกว่า 0 and sends no request", async ({ page }) => {
    await page.goto("/pos/stock/purchasing/reorder");
    await expect(groupCard(page, "เจริญผล ลิคเคอร์")).toBeVisible();

    await page.getByRole("textbox", { name: "จำนวนสั่ง Jameson" }).fill("0");
    await page.getByRole("button", { name: "สร้างใบสั่งซื้อ 2 ใบ" }).click();
    await expect(page.getByText("มากกว่า 0")).toBeVisible();
    expect(await writes(page, "POST", /\/api\/purchasing\/reorder\/po$/)).toHaveLength(0);
  });

  test("pending create shows กำลังสร้าง… and locks submit", async ({ page }) => {
    await openReorderWith(page, [{ kind: "writeDelay", ms: 800 }]);
    await expect(groupCard(page, "เจริญผล ลิคเคอร์")).toBeVisible();
    await page.getByRole("button", { name: "สร้างใบสั่งซื้อ 2 ใบ" }).click();
    const pendingBtn = page.getByRole("button", { name: "กำลังสร้าง…" });
    await expect(pendingBtn).toBeVisible();
    await expect(pendingBtn).toBeDisabled();
    await expect(page.getByText("สร้างร่างใบสั่งซื้อ 2 ใบ")).toBeVisible();
  });

  test("network failure reuses the same Idempotency-Key when unchanged, and rotates when qty changes", async ({ page }) => {
    await openReorderWith(page, [{ kind: "failOnce", op: "reorder", value: "network" }]);
    await expect(groupCard(page, "เจริญผล ลิคเคอร์")).toBeVisible();

    await page.getByRole("button", { name: "สร้างใบสั่งซื้อ 2 ใบ" }).click();
    await expect(page.getByText("สร้างใบสั่งซื้อไม่สำเร็จ ลองอีกครั้ง")).toBeVisible();

    await page.getByRole("button", { name: "สร้างใบสั่งซื้อ 2 ใบ" }).click();
    await expect(page.getByText("สร้างร่างใบสั่งซื้อ 2 ใบ")).toBeVisible();

    const firstAttemptWrites = await writes(page, "POST", /\/api\/purchasing\/reorder\/po$/);
    expect(firstAttemptWrites).toHaveLength(2);
    expect(firstAttemptWrites[0]?.idempotencyKey).toMatch(UUID_RE);
    expect(firstAttemptWrites[1]?.idempotencyKey).toBe(firstAttemptWrites[0]?.idempotencyKey);

    // Reload for fresh mock state, fail once, edit qty, and retry → must use a new Idempotency-Key
    await openReorderWith(page, [{ kind: "failOnce", op: "reorder", value: "network" }]);
    await expect(groupCard(page, "เจริญผล ลิคเคอร์")).toBeVisible();

    await page.getByRole("button", { name: "สร้างใบสั่งซื้อ 2 ใบ" }).click();
    await expect(page.getByText("สร้างใบสั่งซื้อไม่สำเร็จ ลองอีกครั้ง")).toBeVisible();

    await page.getByRole("textbox", { name: "จำนวนสั่ง Jameson" }).fill("2");
    await page.getByRole("button", { name: "สร้างใบสั่งซื้อ 2 ใบ" }).click();
    await expect(page.getByText("สร้างร่างใบสั่งซื้อ 2 ใบ")).toBeVisible();

    const secondAttemptWrites = await writes(page, "POST", /\/api\/purchasing\/reorder\/po$/);
    expect(secondAttemptWrites).toHaveLength(2);
    expect(secondAttemptWrites[0]?.idempotencyKey).toMatch(UUID_RE);
    expect(secondAttemptWrites[1]?.idempotencyKey).toMatch(UUID_RE);
    expect(secondAttemptWrites[1]?.idempotencyKey).not.toBe(secondAttemptWrites[0]?.idempotencyKey);
  });
});

test.describe("AC 10 — default-supplier picker on unassigned rows (PG5)", () => {
  test("picking a supplier sends PUT and moves Gin into that supplier group checked", async ({ page }) => {
    await page.goto("/pos/stock/purchasing/reorder");
    await expect(groupCard(page, "ยังไม่มีผู้ขายประจำ")).toBeVisible();

    await pick(page, /ผู้ขายประจำ Gin/, "เจริญผล ลิคเคอร์");

    const charoen = groupCard(page, "เจริญผล ลิคเคอร์");
    await expect(charoen).toContainText("Gin");
    await expect(charoen.getByRole("checkbox", { name: "สั่ง Gin" })).toBeChecked();
    await expect(groupCard(page, "ยังไม่มีผู้ขายประจำ")).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC10-reorder-assigned.png` });

    const logged = await writes(page, "PUT", new RegExp(`/api/purchasing/reorder/items/${GIN}/supplier$`));
    expect(logged).toHaveLength(1);
    expect(logged[0]?.body).toEqual({ supplierId: P.charoenphol });
  });

  test("PUT failure shows Toast error and keeps Gin unassigned", async ({ page }) => {
    await openReorderWith(page, [{ kind: "failOnce", op: "setSupplier", value: "network" }]);
    await expect(groupCard(page, "ยังไม่มีผู้ขายประจำ")).toBeVisible();

    await pick(page, /ผู้ขายประจำ Gin/, "เจริญผล ลิคเคอร์");

    await expect(page.getByText("ตั้งผู้ขายประจำไม่สำเร็จ")).toBeVisible();
    await expect(groupCard(page, "ยังไม่มีผู้ขายประจำ")).toContainText("Gin");
  });
});

test.describe("AC 11 — responsive 1024 × 768 and 390 × 844", () => {
  test("fits 1024 × 768 table without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto("/pos/stock/purchasing/reorder");
    await expect(groupCard(page, "เจริญผล ลิคเคอร์")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow).toBe(false);
    await page.screenshot({ path: `${PROOF}/AC11-reorder-1024.png` });
  });

  test("renders cards and full-width create button at 390 × 844", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/pos/stock/purchasing/reorder");
    await expect(groupCard(page, "เจริญผล ลิคเคอร์")).toBeVisible();
    // At 390 the shared POS top bar is wider than the phone (BRIEF-107 / BRIEF-112 precedent): check <main> fits.
    const overflow = await page.locator("main").evaluate((main) => main.scrollWidth > main.clientWidth);
    expect(overflow).toBe(false);

    const cardBox = await groupCard(page, "เจริญผล ลิคเคอร์").boundingBox();
    const buttonBox = await page.getByRole("button", { name: "สร้างใบสั่งซื้อ 2 ใบ" }).boundingBox();
    expect(Math.abs((buttonBox?.width ?? 0) - (cardBox?.width ?? 0))).toBeLessThanOrEqual(2);
    await page.screenshot({ path: `${PROOF}/AC11-reorder-390.png` });
  });
});
