import { expect, test, type Page } from "@playwright/test";

// BRIEF-106 AC 2–10 — ของหาย list, detail, explain and adjust on the MSW mocks (P-9). Mock state lives in the page:
// a test opens /pos/stock, sets its controls, then reaches ของหาย through the tab (client navigation keeps the state).
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

type LossControl =
  | { kind: "lossMode"; mode: "delay" | "empty" | "error" | null }
  | { kind: "failExplainOnce"; value: "network" }
  | { kind: "failAdjustOnce"; value: "network" }
  | { kind: "adjustRefuse"; code: "INVENTORY_ITEM_ARCHIVED" }
  | { kind: "writeDelay"; ms: number };

const JAMESON_ID = "a0000000-0000-4000-8000-000000000001";
const GIN_ID = "a0000000-0000-4000-8000-000000000002";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PROOF = "../../.field-kit/proof";

// The loss mock controls are part of the build (P-9): assert they exist, so a missing one fails as an assertion.
async function expectStockMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { stock?: unknown } }).__posMock?.stock))
    .toBe("object");
}

async function control(page: Page, value: LossControl) {
  await expectStockMock(page);
  await page.evaluate(
    (arg) => (window as unknown as { __posMock: { stock: { control: (v: unknown) => void } } }).__posMock.stock.control(arg),
    value,
  );
}

async function writes(page: Page, path: string): Promise<WriteEntry[]> {
  await expectStockMock(page);
  const all = await page.evaluate(() =>
    (window as unknown as { __posMock: { stock: { writes: () => WriteEntry[] } } }).__posMock.stock.writes(),
  );
  return all.filter((entry) => entry.method === "POST" && new URL(entry.url).pathname.endsWith(path));
}

/** Every GET /inventory/loss query, in order (reports.spec.ts pattern). */
function captureLossGets(page: Page): string[] {
  const searches: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.endsWith("/api/inventory/loss")) searches.push(url.search);
  });
  return searches;
}

// Same rule as the app (Asia/Bangkok, no DST; mock venue cutoff 06:00).
function businessToday(): string {
  return new Date(Date.now() + 7 * 3600_000 - 6 * 3600_000).toISOString().slice(0, 10);
}

const tabs = (page: Page) => page.getByRole("tablist", { name: "สต็อก" });
const lossTable = (page: Page) => page.getByRole("table", { name: "ของหาย" });
const lossRow = (page: Page, name: string) =>
  lossTable(page).getByRole("row").filter({ has: page.getByRole("rowheader", { name: new RegExp(`^${name}`) }) });
const chips = (page: Page) => page.getByRole("group", { name: "ช่วงเวลา" });
const containers = (page: Page) => page.getByRole("table", { name: "ภาชนะ" });
const containerRow = (page: Page, name: string) =>
  containers(page).getByRole("row").filter({ has: page.getByRole("rowheader", { name, exact: true }) });
const drawer = (page: Page) => page.getByRole("dialog");

/** Opens /pos/stock, applies the controls, then the ของหาย tab. */
async function lossWith(page: Page, controls: LossControl[] = []) {
  await page.goto("/pos/stock");
  await expect(tabs(page)).toBeVisible();
  for (const value of controls) await control(page, value);
  await tabs(page).getByRole("tab", { name: "นับสต็อก / ของหาย" }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/loss/);
}

async function jamesonDetail(page: Page, controls: LossControl[] = []) {
  await lossWith(page, controls);
  await lossRow(page, "Jameson").click();
  await expect(page.getByRole("heading", { name: "Jameson", level: 1 })).toBeVisible();
}

test("AC 2: manager tabs, the loss list under ของหาย; staff sees ไม่มีสิทธิ์", async ({ page }) => {
  await page.goto("/pos/stock");
  await expect(tabs(page).getByRole("tab")).toHaveText(["รายการสต็อก", "นับสต็อก / ของหาย", "จัดซื้อ"]);
  await expect(tabs(page).getByRole("tab", { name: "รายการสต็อก" })).toHaveAttribute("aria-selected", "true");

  await tabs(page).getByRole("tab", { name: "นับสต็อก / ของหาย" }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/loss$/);
  await expect(tabs(page).getByRole("tab", { name: "นับสต็อก / ของหาย" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tablist", { name: "นับสต็อก / ของหาย" }).getByRole("tab")).toHaveText(["ของหาย", /^ยังมีของ/, "นับสต็อก", "ประวัติ"]);
  await expect(lossRow(page, "Jameson")).toBeVisible();
});

test("AC 2: staff on /pos/stock/loss gets the shared denied screen", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("pos-mock-role", "staff"));
  await page.goto("/pos/stock");
  await expect(page.getByRole("tablist", { name: "สต็อก" })).toHaveCount(0);
  await page.goto("/pos/stock/loss");
  await expect(page.getByRole("heading", { name: "ไม่มีสิทธิ์" })).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC2-loss-denied.png` });
});

test("AC 3: tiles and rows from the mock values (P-3, P-4)", async ({ page }) => {
  await lossWith(page);
  const tiles = page.getByRole("group", { name: "สรุปของหาย" });
  await expect(tiles.getByRole("article")).toHaveCount(4);
  await expect(tiles.getByRole("article").nth(0)).toContainText("หายรวม (ที่มูลค่าทุน)");
  await expect(tiles.getByRole("article").nth(0)).toContainText("฿425.00");
  await expect(tiles.getByRole("article").nth(1)).toContainText("เกินเกณฑ์ 10%");
  await expect(tiles.getByRole("article").nth(1)).toContainText("1 รายการ");
  await expect(tiles.getByRole("article").nth(1)).toContainText("Jameson");
  await expect(tiles.getByRole("article").nth(2)).toContainText("ต้องตรวจ");
  await expect(tiles.getByRole("article").nth(2)).toContainText("อาจลืมกด 1 · ยังมีของ ไม่ตรง 1");
  await expect(tiles.getByRole("article").nth(3)).toContainText("ตัดออกมีเหตุผล");
  await expect(tiles.getByRole("article").nth(3)).toContainText("≈ ฿60.00");
  await expect(tiles.getByRole("article").nth(3)).toContainText("ไม่นับเป็นของหาย");

  await expect(lossTable(page).getByRole("rowheader")).toHaveText([/^Jameson/, /^ปีกไก่/, /^Syrup/, /^Gin/]);
  const jameson = lossRow(page, "Jameson");
  for (const text of ["A · ขวด 700 ml", "3 ขวด", "1,830 / 2,100 ml", "230 ml · 11%", "฿390.00", "รวม ยังมีของ ไม่ตรง ฿45.00", "เกินเกณฑ์", "ยังมีของ ไม่ตรง"]) {
    await expect(jameson).toContainText(text);
  }
  const gin = lossRow(page, "Gin");
  for (const text of ["1 ขวด", "1,050 / 700 ml", "ขายเกิน 1 ขวด", "อาจลืมกดเปิดของใหม่"]) await expect(gin).toContainText(text);
  await expect(gin.getByRole("cell").nth(2)).toHaveText("—");
  await expect(gin.getByRole("cell").nth(3)).toContainText("—");
  const wings = lossRow(page, "ปีกไก่");
  for (const text of ["A · ชิ้น", "2 ชิ้น", "฿30.00", "฿15.00 / ชิ้น"]) await expect(wings).toContainText(text);
  await page.screenshot({ path: `${PROOF}/AC3-loss-loaded.png` });
});

test("AC 3: loading skeleton, empty copy, error + retry", async ({ page }) => {
  await lossWith(page, [{ kind: "lossMode", mode: "delay" }]);
  await expect(page.getByLabel("กำลังโหลดรายงานของหาย")).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC3-loss-loading.png` });
  await expect(lossRow(page, "Jameson")).toBeVisible();

  await control(page, { kind: "lossMode", mode: "empty" });
  await chips(page).getByRole("button", { name: "เดือนนี้" }).click();
  await expect(page.getByText("ยังไม่มีการเปิดของใหม่ในช่วงนี้")).toBeVisible();
  await expect(page.getByText(/ให้บาร์กด เปิดของใหม่ ที่รายการสต็อกทุกครั้งที่เปิดขวด/)).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC3-loss-empty.png` });

  await control(page, { kind: "lossMode", mode: "error" });
  await chips(page).getByRole("button", { name: "7 วันล่าสุด" }).click();
  await expect(page.getByText("โหลดรายงานของหายไม่สำเร็จ")).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC3-loss-error.png` });
  await control(page, { kind: "lossMode", mode: null });
  await page.getByRole("button", { name: "ลองอีกครั้ง" }).click();
  await expect(lossRow(page, "Jameson")).toBeVisible();
});

test("AC 4: each chip sends its query; ต้องดู n; a bad custom range sends nothing", async ({ page }) => {
  const gets = captureLossGets(page);
  await lossWith(page);
  await expect(lossRow(page, "Jameson")).toBeVisible();
  await expect(chips(page).getByRole("button", { name: "7 วันล่าสุด" })).toHaveAttribute("aria-pressed", "true");
  expect(gets.at(-1)).toBe("");

  const today = businessToday();
  await chips(page).getByRole("button", { name: "เดือนนี้" }).click();
  await expect.poll(() => gets.at(-1)).toBe(`?from=${today.slice(0, 8)}01&to=${today}`);

  await chips(page).getByRole("button", { name: "7 วันล่าสุด" }).click();
  const flaggedChip = chips(page).getByRole("button", { name: /ต้องดู/ });
  await expect(flaggedChip).toContainText("2");
  await flaggedChip.click();
  await expect.poll(() => gets.at(-1)).toBe("?flagged=true");
  await expect(lossTable(page).getByRole("rowheader")).toHaveText([/^Jameson/, /^Gin/]);
  await page.screenshot({ path: `${PROOF}/AC4-loss-flagged.png` });

  await chips(page).getByRole("button", { name: "กำหนดเอง" }).click();
  const before = gets.length;
  const segments = page.getByRole("group", { name: "ช่วงวันที่" }).getByRole("spinbutton");
  await segments.first().click();
  await page.keyboard.type("01012026");
  await segments.nth(3).click();
  await page.keyboard.type("01062026");
  await expect(page.getByText("ช่วงเวลาต้องไม่เกิน 92 วัน")).toBeVisible();
  expect(gets.slice(before).some((search) => search.includes("from=2026-01-01"))).toBe(false);
});

test("AC 5: a row opens the detail with the period; back keeps the chip", async ({ page }) => {
  await lossWith(page);
  await chips(page).getByRole("button", { name: "เดือนนี้" }).click();
  await lossRow(page, "Jameson").click();
  await expect(page).toHaveURL(new RegExp(`/pos/stock/loss/${JAMESON_ID}\\?period=month$`));
  await page.getByRole("button", { name: "กลับไปของหาย" }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/loss\?period=month$/);
  await expect(chips(page).getByRole("button", { name: "เดือนนี้" })).toHaveAttribute("aria-pressed", "true");
});

test("AC 6: Jameson detail — rows oldest first, open now, explanation card", async ({ page }) => {
  await jamesonDetail(page);
  await expect(page.getByRole("navigation", { name: "ตำแหน่งหน้า" })).toHaveText("ของหาย › Jameson");
  await expect(page.getByText(/ขวด 700 ml · เกณฑ์ 10%/)).toBeVisible();
  await expect(page.getByText("เปิด 3 ขวด · ใช้ไป 1,830 ml")).toBeVisible();
  await expect(page.getByText("หายไม่ทราบเหตุ 230 ml (11%) · ฿390.00")).toBeVisible();
  await expect(page.getByRole("button", { name: "ปรับยอด" })).toBeVisible();

  await expect(containers(page).getByRole("rowheader")).toHaveText(["ขวดที่ 1", "ขวดที่ 2", "ขวดที่ 3", "ขวดที่เปิดอยู่"]);
  const first = containerRow(page, "ขวดที่ 1");
  for (const text of ["เปิดครั้งก่อน", "680 ml", "20 ml · 3%"]) await expect(first).toContainText(text);
  const second = containerRow(page, "ขวดที่ 2");
  for (const text of [/เปิด \d{1,2} \S+ \d{2}:\d{2} · ต้น/, "640 ml", "60 ml · 9%"]) await expect(second).toContainText(text);
  const third = containerRow(page, "ขวดที่ 3");
  for (const text of [/เปิด \d{1,2} \S+ \d{2}:\d{2} · Beam/, "510 ml", "150 ml · 21%", "เกินเกณฑ์", "แตก / หก 40 ml"]) {
    await expect(third).toContainText(text);
  }
  await expect(third.getByRole("button", { name: "ใส่เหตุผล" })).toBeVisible();
  const now = containerRow(page, "ขวดที่เปิดอยู่");
  for (const text of ["ยังเปิดอยู่", "510 ml", "กำลังใช้"]) await expect(now).toContainText(text);

  const card = page.getByRole("region", { name: "ตัดออกมีเหตุผล" });
  await expect(card).toContainText(/ขวดที่ 3 · แตก \/ หก 40 ml · ≈฿60\.00 · Beam .+ · ขวดหล่นตอนเปิด/);
  await expect(page.getByText("ยังมีของ · ไม่ตรง · 100 ml")).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC6-detail-jameson.png` });
});

test("AC 7: a sold-beyond open shows the warning and no ใส่เหตุผล", async ({ page }) => {
  await lossWith(page);
  await lossRow(page, "Gin").click();
  await expect(page).toHaveURL(new RegExp(`/pos/stock/loss/${GIN_ID}`));
  const alert = page.getByRole("alert").filter({ hasText: "อาจลืมกด เปิดของใหม่" });
  await expect(alert).toContainText(
    "ใช้ไป 1,050 ml หลังเปิดครั้งเดียว (ขวดละ 700 ml) — คำนวณของหายของช่วงนี้ไม่ได้ · บอกบาร์ให้กดทุกครั้งที่เปิดขวด",
  );
  const row = containerRow(page, "ขวดที่ 1");
  await expect(row.getByRole("cell").nth(2)).toHaveText("—");
  await expect(row.getByRole("button", { name: "ใส่เหตุผล" })).toHaveCount(0);
  await page.screenshot({ path: `${PROOF}/AC7-detail-sold-beyond.png` });
});

test("AC 8: ใส่เหตุผล — validation, pending, network failure keeps the key, success refetches", async ({ page }) => {
  await jamesonDetail(page, [{ kind: "failExplainOnce", value: "network" }]);
  await containerRow(page, "ขวดที่ 3").getByRole("button", { name: "ใส่เหตุผล" }).click();
  await expect(drawer(page)).toContainText("ใส่เหตุผล · Jameson ขวดที่ 3");
  await expect(drawer(page)).toContainText("หายไม่ทราบเหตุ 150 ml");

  const qty = drawer(page).getByRole("textbox", { name: "จำนวนที่รู้สาเหตุ" });
  await qty.fill("200");
  await drawer(page).getByRole("radio", { name: "อื่น ๆ (ต้องใส่หมายเหตุ)" }).check();
  await drawer(page).getByRole("button", { name: "บันทึกเหตุผล" }).click();
  await expect(drawer(page)).toContainText("ไม่เกิน 150 ml ที่หายในขวดนี้");
  await expect(drawer(page)).toContainText("กรุณาใส่หมายเหตุ");
  await expect(drawer(page)).toContainText("ยังบันทึกไม่ได้ — แก้ 2 จุด");
  await page.screenshot({ path: `${PROOF}/AC8-explain-invalid.png` });
  expect(await writes(page, "/explanations")).toHaveLength(0);

  await qty.fill("60");
  await drawer(page).getByRole("radio", { name: "แตก / หก" }).check();
  await expect(drawer(page)).toContainText("หายไม่ทราบเหตุ 150 → 90 ml · ≈฿90.00 ย้ายไป ตัดออกมีเหตุผล · คงเหลือไม่เปลี่ยน");
  await drawer(page).getByRole("button", { name: "บันทึกเหตุผล" }).click();
  await expect(page.getByText("บันทึกเหตุผลไม่สำเร็จ")).toBeVisible();
  await expect(qty).toHaveValue("60");

  await control(page, { kind: "writeDelay", ms: 1500 });
  await drawer(page).getByRole("button", { name: "บันทึกเหตุผล" }).click();
  await expect(drawer(page).getByRole("button", { name: "กำลังบันทึก…" })).toBeDisabled();
  await page.screenshot({ path: `${PROOF}/AC8-explain-pending.png` });
  await expect(page.getByText("บันทึกเหตุผลแล้ว")).toBeVisible();
  await expect(page.getByText("Jameson ขวดที่ 3 · แตก / หก 60 ml · หายไม่ทราบเหตุเหลือ 90 ml")).toBeVisible();
  await expect(drawer(page)).toHaveCount(0);
  await expect(containerRow(page, "ขวดที่ 3")).toContainText("90 ml · 13%");
  await expect(containerRow(page, "ขวดที่ 3")).toContainText("แตก / หก 60 ml");
  await page.screenshot({ path: `${PROOF}/AC8-explain-done.png` });

  const posts = await writes(page, "/explanations");
  expect(posts).toHaveLength(2);
  expect(posts[1]?.body).toEqual({ qty: "60", reason: "spill" });
  expect(posts[0]?.idempotencyKey).toMatch(UUID);
  expect(posts[1]?.idempotencyKey).toBe(posts[0]?.idempotencyKey);
});

test("AC 9: ปรับยอด — effect line, client errors, 409 form message, network keeps clientKey", async ({ page }) => {
  await jamesonDetail(page, [{ kind: "adjustRefuse", code: "INVENTORY_ITEM_ARCHIVED" }, { kind: "failAdjustOnce", value: "network" }]);
  await page.getByRole("button", { name: "ปรับยอด" }).click();
  await expect(drawer(page)).toContainText("ปรับยอด · Jameson");
  await expect(drawer(page)).toContainText("คงเหลือ 1 ขวด + 420 ml · ใช้กับของที่ยังไม่ได้เปิด เช่น ขวดแตกทั้งขวด");
  await expect(drawer(page).getByRole("radio", { name: "ลด" })).toBeChecked();

  const containersBox = drawer(page).getByRole("textbox", { name: "จำนวน" });
  const rest = drawer(page).getByRole("textbox", { name: "เศษ" });
  await containersBox.fill("0");
  await rest.fill("800");
  await drawer(page).getByRole("radio", { name: "แตก / หก" }).check();
  await drawer(page).getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(drawer(page)).toContainText("เศษต้องน้อยกว่า 700 ml");
  await rest.fill("0");
  await expect(drawer(page)).toContainText("ต้องมากกว่า 0");
  expect(await writes(page, "/adjustments")).toHaveLength(0);

  await containersBox.fill("1");
  await expect(drawer(page)).toContainText("คงเหลือ 1 ขวด + 420 ml → 0 ขวด + 420 ml · −≈฿1,050.00 · บันทึกเป็น ปรับยอด");
  await page.screenshot({ path: `${PROOF}/AC9-adjust-form.png` });
  await drawer(page).getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(page.getByText("ปรับยอดไม่สำเร็จ")).toBeVisible();
  await expect(containersBox).toHaveValue("1");

  await drawer(page).getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(drawer(page)).toContainText("รายการนี้ปิดใช้งานแล้ว");
  await page.screenshot({ path: `${PROOF}/AC9-adjust-refused.png` });

  await drawer(page).getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(page.getByText("ปรับยอดแล้ว")).toBeVisible();
  await expect(page.getByText("Jameson · −1 ขวด")).toBeVisible();
  await expect(drawer(page)).toHaveCount(0);

  const posts = await writes(page, `/inventory/items/${JAMESON_ID}/adjustments`);
  expect(posts).toHaveLength(3);
  expect(posts[0]?.body).toEqual({ direction: "out", qty: "700", reason: "spill", clientKey: expect.stringMatching(UUID) });
  expect(posts.map((post) => post.body?.clientKey)).toEqual(Array(3).fill(posts[0]?.body?.clientKey));
});

test.describe("1024 × 768", () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  test("AC 10: the list table narrows and names truncate", async ({ page }) => {
    await lossWith(page);
    const name = lossRow(page, "Jameson").getByRole("rowheader").locator("[data-name]");
    await expect(name).toHaveCSS("text-overflow", "ellipsis");
    await expect(name).toHaveCSS("white-space", "nowrap");
    await page.screenshot({ path: `${PROOF}/AC10-loss-1024.png` });
  });
});

test.describe("390 × 844", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("AC 10: cards, short tab labels, full-width drawer, ปรับยอด in the header", async ({ page }) => {
    await page.goto("/pos/stock");
    await expect(tabs(page).getByRole("tab")).toHaveText(["รายการ", "นับ / ของหาย", "จัดซื้อ"]);
    await tabs(page).getByRole("tab", { name: "นับ / ของหาย" }).click();
    const cards = page.getByRole("list", { name: "ของหาย" });
    await expect(cards.getByRole("listitem")).toHaveCount(4);
    await expect(lossTable(page)).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC10-loss-390.png` });

    await cards.getByRole("listitem").filter({ hasText: "Jameson" }).click();
    await expect(page.getByRole("list", { name: "ภาชนะ" }).getByRole("listitem")).toHaveCount(4);
    await expect(page.getByRole("button", { name: "ปรับยอด" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC10-detail-390.png` });

    await page.getByRole("button", { name: "ปรับยอด" }).click();
    const box = await drawer(page).boundingBox();
    expect(box?.width).toBe(390);
    await page.screenshot({ path: `${PROOF}/AC10-drawer-390.png` });
  });
});
