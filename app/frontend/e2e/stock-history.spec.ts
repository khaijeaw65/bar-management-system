import { expect, test, type Page } from "@playwright/test";

// BRIEF-108 AC 10–11 — the stock history list on the MSW mocks (P-9, P-10). Mock state lives in the page: a test opens
// /pos/stock, sets its controls, then reaches ประวัติ through the tabs (client navigation keeps the state).
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

type Control = { kind: "historyMode"; mode: "delay" | "empty" | "error" | null };

const JAMESON_ID = "a0000000-0000-4000-8000-000000000001";
const PROOF = "../../.field-kit/proof";

async function control(page: Page, value: Control) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { stock?: unknown } }).__posMock?.stock))
    .toBe("object");
  await page.evaluate(
    (arg) => (window as unknown as { __posMock: { stock: { control: (v: unknown) => void } } }).__posMock.stock.control(arg),
    value,
  );
}

/** Every GET /inventory/transactions query, in order (reports.spec.ts pattern). */
function captureGets(page: Page): URLSearchParams[] {
  const searches: URLSearchParams[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.endsWith("/api/inventory/transactions")) searches.push(url.searchParams);
  });
  return searches;
}

const tabs = (page: Page) => page.getByRole("tablist", { name: "สต็อก" });
const subTabs = (page: Page) => page.getByRole("tablist", { name: "นับสต็อก / ของหาย" });
const history = (page: Page) => page.getByRole("table", { name: "ประวัติสต็อก" });
const rows = (page: Page) => history(page).locator("tbody tr");
const chips = (page: Page) => page.getByRole("group", { name: "ประเภท" });
const more = (page: Page) => page.getByRole("button", { name: "โหลดเพิ่ม" });

/** /pos/stock → controls → นับสต็อก / ของหาย → ประวัติ. */
async function historyWith(page: Page, controls: Control[] = []) {
  await page.goto("/pos/stock");
  await expect(tabs(page)).toBeVisible();
  for (const value of controls) await control(page, value);
  await tabs(page).getByRole("tab", { name: page.viewportSize()?.width === 390 ? "นับ / ของหาย" : "นับสต็อก / ของหาย" }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/loss/);
  await subTabs(page).getByRole("tab", { name: "ประวัติ", exact: true }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/history$/);
}

test("AC 10: rows from the mock values; โหลดเพิ่ม appends the next page by cursor (P-9)", async ({ page }) => {
  const gets = captureGets(page);
  await historyWith(page);

  await expect(history(page).getByRole("columnheader")).toHaveText(["เวลา", "รายการ", "ประเภท", "จำนวน", "โดย · อ้างอิง"]);
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).nth(0).getByRole("cell").first()).toHaveText(/^\d{1,2} \S+ \d{2}:\d{2}$/);
  for (const text of ["Jameson", "นับ", "−120 ml", "Beam", "นับสต็อก"]) await expect(rows(page).nth(0)).toContainText(text);
  for (const text of ["Jameson", "ปรับยอด", "−1 ขวด", "Beam", "แตก / หก"]) await expect(rows(page).nth(1)).toContainText(text);
  for (const text of ["Gin", "ขาย", "−30 ml", "ต้น", "ออเดอร์"]) await expect(rows(page).nth(2)).toContainText(text);
  await expect(chips(page).getByRole("button")).toHaveText(["ทั้งหมด", "ขาย", "รับของ", "เปิดของใหม่", "ปรับยอด", "นับ"]);
  await expect(chips(page).getByRole("button", { name: "ทั้งหมด" })).toHaveAttribute("aria-pressed", "true");
  await expect(history(page)).not.toContainText("คงเหลือหลัง");
  expect(gets).toHaveLength(1);
  expect(gets[0]?.toString()).toBe("");
  await page.screenshot({ path: `${PROOF}/AC10-history-loaded.png` });

  await more(page).click();
  await expect(rows(page)).toHaveCount(5);
  for (const text of ["Syrup", "รับของ", "+750 ml", "Beam"]) await expect(rows(page).nth(3)).toContainText(text);
  for (const text of ["ปีกไก่", "ยอดเริ่มต้น", "+40 ชิ้น", "—"]) await expect(rows(page).nth(4)).toContainText(text);
  await expect(more(page)).toHaveCount(0);
  expect(gets).toHaveLength(2);
  expect(gets[1]?.get("cursor")).toBe("page-2");
});

test("AC 10: the type chip and the item search filter through the API", async ({ page }) => {
  const gets = captureGets(page);
  await historyWith(page);
  await expect(rows(page)).toHaveCount(3);

  await chips(page).getByRole("button", { name: "ปรับยอด" }).click();
  await expect(chips(page).getByRole("button", { name: "ปรับยอด" })).toHaveAttribute("aria-pressed", "true");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).nth(0)).toContainText("−1 ขวด");
  await expect(page).toHaveURL(/[?&]type=adjustment/);
  expect(gets.at(-1)?.get("type")).toBe("adjustment");
  expect(gets.at(-1)?.get("itemId")).toBeNull();

  await chips(page).getByRole("button", { name: "ทั้งหมด" }).click();
  await expect(rows(page)).toHaveCount(3);
  const search = page.getByRole("combobox", { name: "ค้นหารายการสต็อก" });
  await search.fill("jam");
  await page.getByRole("option", { name: "Jameson" }).click();
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).nth(0)).toContainText("Jameson");
  await expect(rows(page).nth(1)).toContainText("Jameson");
  await expect(page).toHaveURL(new RegExp(`[?&]itemId=${JAMESON_ID}`));
  expect(gets.at(-1)?.get("itemId")).toBe(JAMESON_ID);
  expect(gets.at(-1)?.get("type")).toBeNull();
  await page.screenshot({ path: `${PROOF}/AC10-history-filtered.png` });
});

test("AC 10: loading skeleton, empty copy, error + retry", async ({ page }) => {
  await historyWith(page, [{ kind: "historyMode", mode: "delay" }]);
  await expect(page.locator('[aria-busy="true"]')).toBeVisible();
  await expect(subTabs(page)).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC10-history-loading.png` });
  await expect(history(page)).toBeVisible();

  await historyWith(page, [{ kind: "historyMode", mode: "empty" }]);
  await expect(page.getByText("ไม่มีรายการ", { exact: true })).toBeVisible();
  await expect(page.getByText("ยังไม่มีการเคลื่อนไหวของสต็อกในตัวกรองนี้")).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC10-history-empty.png` });

  await historyWith(page, [{ kind: "historyMode", mode: "error" }]);
  const alert = page.getByRole("alert").filter({ has: page.getByRole("button", { name: "ลองอีกครั้ง" }) });
  await expect(alert).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC10-history-error.png` });
  await control(page, { kind: "historyMode", mode: null });
  await alert.getByRole("button", { name: "ลองอีกครั้ง" }).click();
  await expect(history(page)).toBeVisible();
});

test("AC 11: 390 — history as cards, name first", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await historyWith(page);
  await expect(history(page)).toHaveCount(0);
  const cards = page.getByRole("list", { name: "ประวัติสต็อก" }).getByRole("listitem");
  await expect(cards).toHaveCount(3);
  for (const text of ["Jameson", "นับ", "−120 ml", "Beam", "นับสต็อก"]) await expect(cards.nth(0)).toContainText(text);
  await expect(more(page)).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC11-history-390.png`, fullPage: true });
});
