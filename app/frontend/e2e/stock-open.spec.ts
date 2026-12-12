import { expect, test, type Page } from "@playwright/test";

// BRIEF-102 AC 7–13 — bar staff open a container on /pos/stock, on the MSW mocks (P-11). Mock state lives in the
// page: a test opens a page, sets its controls, then reaches /pos/stock through the rail (client navigation).
test.use({ viewport: { width: 1280, height: 1000 } });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

type OpenControl =
  | { kind: "openResult"; value: "first" | "normal" | "over" | "beyond" }
  | { kind: "failOpenOnce"; value: "network" | "INVENTORY_ITEM_ARCHIVED" }
  | { kind: "undoFailOnce"; status: 409 | 403 }
  | { kind: "sinceOpen"; item: string; value: { used: string; size: string } | null };

const JAMESON_ID = "a0000000-0000-4000-8000-000000000001";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// The open controls are part of the build (P-11): assert they exist, so a missing one fails as an assertion.
async function expectStockMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { stock?: unknown } }).__posMock?.stock))
    .toBe("object");
}

async function control(page: Page, value: OpenControl) {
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

async function openWrites(page: Page): Promise<WriteEntry[]> {
  return (await writes(page)).filter((entry) => entry.method === "POST" && entry.url.endsWith(`/inventory/items/${JAMESON_ID}/open`));
}

async function asRole(page: Page, role: "staff") {
  await page.addInitScript((value) => sessionStorage.setItem("pos-mock-role", value), role);
}

const rail = (page: Page) => page.getByRole("navigation", { name: "เมนูหลัก" });
const list = (page: Page) => page.getByRole("table", { name: "รายการสต็อก" });
const row = (page: Page, name: string) => list(page).getByRole("row").filter({ has: page.getByRole("rowheader", { name, exact: true }) });
const openButton = (page: Page, name: string) => row(page, name).getByRole("button", { name: "เปิดของใหม่" });

/** Opens a POS page, applies the controls, then goes to สต็อก through the rail so the mock keeps its state. */
async function stockWith(page: Page, controls: OpenControl[] = []) {
  await page.goto("/pos/tables");
  for (const value of controls) await control(page, value);
  const stock = rail(page).getByRole("link", { name: "สต็อก" });
  await expect(stock).toBeVisible();
  await stock.click();
  await expect(row(page, "Jameson")).toBeVisible();
}

test.describe("staff", () => {
  test.beforeEach(async ({ page }) => {
    await asRole(page, "staff");
  });

  test("AC-7 staff sees สต็อก in the rail, the bar layout on /pos/stock and the denied state on /pos/stock/new", async ({ page }) => {
    await page.goto("/pos/tables");
    await expect(rail(page).getByRole("link", { name: "สต็อก" })).toBeVisible();

    await page.goto("/pos/stock");
    await expect(row(page, "Jameson")).toBeVisible();
    await expect(row(page, "Jameson")).toContainText("ขายไป 510 / 700 ml");
    await expect(openButton(page, "Jameson")).toBeVisible();
    await expect(page.getByRole("button", { name: "เพิ่มรายการ" })).toHaveCount(0);
    await expect(row(page, "Jameson").getByRole("rowheader").getByRole("link")).toHaveCount(0);
    await expect(page.getByRole("group", { name: "ตัวกรอง" })).toHaveCount(0);

    await page.goto("/pos/stock/new");
    await expect(page.getByRole("heading", { name: /ไม่มีสิทธิ์/ })).toBeVisible();
  });

  test("AC-8 rows that cannot be opened say why and have no button; an out row and a never-opened row have one (DEFECT-020)", async ({ page }) => {
    await stockWith(page, [{ kind: "sinceOpen", item: JAMESON_ID, value: null }]);
    await expect(row(page, "มะนาว")).toContainText("ไม่นับสต็อก");
    await expect(row(page, "Syrup")).toContainText("ไม่มีภาชนะ");
    await expect(row(page, "ปีกไก่")).toContainText("ไม่มีภาชนะ");
    await expect(row(page, "Gin")).toContainText("หมด — รอรับของ");
    for (const name of ["มะนาว", "Syrup", "ปีกไก่"]) await expect(openButton(page, name)).toHaveCount(0);
    await expect(openButton(page, "Gin")).toBeVisible();
    await expect(row(page, "Jameson")).toContainText("ยังไม่เคยเปิด");
    await expect(openButton(page, "Jameson")).toBeVisible();
  });

  test("AC-9 a first open sends one POST with a fresh clientKey, toasts with เลิกทำ and resets the row", async ({ page }) => {
    await stockWith(page, [{ kind: "openResult", value: "first" }]);
    await openButton(page, "Jameson").click();

    await expect(page.getByText("เปิด Jameson ขวดใหม่แล้ว")).toBeVisible();
    await expect(page.getByRole("button", { name: "เลิกทำ" })).toBeVisible();
    await expect(row(page, "Jameson")).toContainText("ขวดใหม่ · ขายไป 0 / 700 ml");
    const posts = await openWrites(page);
    expect(posts).toHaveLength(1);
    expect(String(posts[0]?.body?.clientKey)).toMatch(UUID);
  });

  test("AC-10 within threshold: success toast with the previous container's numbers", async ({ page }) => {
    await stockWith(page, [{ kind: "openResult", value: "normal" }]);
    await openButton(page, "Jameson").click();
    await expect(page.getByText("เปิด Jameson ขวดใหม่แล้ว")).toBeVisible();
    await expect(page.getByText("ขวดก่อนขายไป 630 / 700 ml · หาย 70 ml (10%) อยู่ในเกณฑ์")).toBeVisible();
    await expect(page.getByRole("button", { name: "เลิกทำ" })).toBeVisible();
  });

  test("AC-10 over threshold: warning toast with the whole percentage", async ({ page }) => {
    await stockWith(page, [{ kind: "openResult", value: "over" }]);
    await openButton(page, "Jameson").click();
    await expect(page.getByText("เปิด Jameson ขวดใหม่ · หาย 27%")).toBeVisible();
    await expect(page.getByText("ขวดก่อนขายไป 510 / 700 ml · หาย 190 ml เกินเกณฑ์ — เจ้าของจะเห็นใน ของหาย")).toBeVisible();
    await expect(page.getByRole("button", { name: "เลิกทำ" })).toBeVisible();
  });

  test("AC-10 sold beyond one container: warning toast, no loss", async ({ page }) => {
    await stockWith(page, [{ kind: "openResult", value: "beyond" }]);
    await openButton(page, "Jameson").click();
    await expect(page.getByText("Jameson ขายเกิน 1 ขวด")).toBeVisible();
    await expect(
      page.getByText("ขายไป 1,050 ml ตั้งแต่เปิดครั้งก่อน — อาจลืมกด เปิดของใหม่ · ไม่คิดเป็นของหาย · ครั้งหน้ากดทุกครั้งที่เปิดขวด"),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "เลิกทำ" })).toBeVisible();
  });

  test("AC-11 เลิกทำ sends the DELETE, toasts and puts the old bar back", async ({ page }) => {
    await stockWith(page, [{ kind: "openResult", value: "first" }]);
    await openButton(page, "Jameson").click();
    await expect(row(page, "Jameson")).toContainText("ขวดใหม่ · ขายไป 0 / 700 ml");
    await page.getByRole("button", { name: "เลิกทำ" }).click();

    await expect(page.getByText("เลิกเปิด Jameson ขวดใหม่แล้ว")).toBeVisible();
    await expect(row(page, "Jameson")).toContainText("ขายไป 510 / 700 ml");
    const deletes = (await writes(page)).filter((entry) => entry.method === "DELETE");
    expect(deletes).toHaveLength(1);
    expect(deletes[0]?.url).toMatch(/\/api\/inventory\/opens\/[0-9a-f-]{36}$/);
  });

  for (const status of [409, 403] as const) {
    test(`AC-11 an undo refused with ${status} toasts เลิกทำไม่ได้แล้ว`, async ({ page }) => {
      await stockWith(page, [
        { kind: "openResult", value: "first" },
        { kind: "undoFailOnce", status },
      ]);
      await openButton(page, "Jameson").click();
      await expect(row(page, "Jameson")).toContainText("ขวดใหม่ · ขายไป 0 / 700 ml");
      await page.getByRole("button", { name: "เลิกทำ" }).click();
      await expect(page.getByText("เลิกทำไม่ได้แล้ว", { exact: true })).toBeVisible();
      await expect(row(page, "Jameson")).toContainText("ขวดใหม่ · ขายไป 0 / 700 ml");
    });
  }

  test("AC-12 a network failure offers ลองอีกครั้ง, which resends the same clientKey", async ({ page }) => {
    await stockWith(page, [
      { kind: "openResult", value: "first" },
      { kind: "failOpenOnce", value: "network" },
    ]);
    await openButton(page, "Jameson").click();
    await expect(page.getByText("เปิดของใหม่ไม่สำเร็จ")).toBeVisible();
    await page.getByRole("button", { name: "ลองอีกครั้ง" }).click();

    await expect(page.getByText("เปิด Jameson ขวดใหม่แล้ว")).toBeVisible();
    const posts = await openWrites(page);
    expect(posts).toHaveLength(2);
    expect(posts[0]?.body?.clientKey).toBe(posts[1]?.body?.clientKey);
  });

  test("AC-12 another 4xx shows the server message with no retry", async ({ page }) => {
    await stockWith(page, [{ kind: "failOpenOnce", value: "INVENTORY_ITEM_ARCHIVED" }]);
    await openButton(page, "Jameson").click();
    await expect(page.getByText("เปิดของใหม่ไม่สำเร็จ")).toBeVisible();
    await expect(page.getByText("รายการนี้ปิดใช้งานแล้ว")).toBeVisible();
    await expect(page.getByRole("button", { name: "ลองอีกครั้ง" })).toHaveCount(0);
  });

  test("AC-12 a double click sends exactly one POST", async ({ page }) => {
    await stockWith(page, [{ kind: "openResult", value: "first" }]);
    await openButton(page, "Jameson").dblclick();
    await expect(page.getByText("เปิด Jameson ขวดใหม่แล้ว")).toBeVisible();
    expect(await openWrites(page)).toHaveLength(1);
  });
});

test("AC-13 the manager list keeps chips, add and row links, and gains the open column", async ({ page }) => {
  await stockWith(page);
  await expect(page.getByRole("group", { name: "ตัวกรอง" })).toBeVisible();
  await expect(page.getByRole("button", { name: "เพิ่มรายการ" })).toBeVisible();
  await expect(row(page, "Jameson").getByRole("link", { name: "Jameson" })).toBeVisible();
  await expect(row(page, "Jameson")).toContainText("ขายไป 510 / 700 ml");
  await expect(openButton(page, "Jameson")).toBeVisible();
  await expect(row(page, "มะนาว")).not.toContainText(/ปกติ|ใกล้หมด|หมด/);
});
