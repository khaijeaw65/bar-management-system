import { expect, test, type Page, type Request } from "@playwright/test";

// BRIEF-147 AC 8–11 — the owner's ticket report on the MSW mocks (§9 P-10). Clock: ส. 12 ธ.ค. 2569 20:30 Bangkok.
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface ReportControls {
  reportBefore?: true;
  reportEmpty?: true;
  reportDelayMs?: number;
  reportStatus?: 404 | 500;
}

const NOW = new Date("2026-12-12T13:30:00Z");
/** 18:30 Bangkok — before Vinyl Night vol.3 starts. */
const EARLY = new Date("2026-12-12T11:30:00Z");
const PROOF = "../../.field-kit/proof";
const STORAGE = "mock-ticket-door";
// The POS Vinyl Night vol.3 (mocks/events.ts eventId(2)) — published, ticketed.
const EVENT = "e1000000-0000-4000-8000-000000000002";
const VINYL = "Vinyl Night vol.3";
const REPORT = `/pos/reservations/events/${EVENT}/tickets`;

async function asRole(page: Page, role: "staff") {
  await page.addInitScript((value) => sessionStorage.setItem("pos-mock-role", value), role);
}

async function preset(page: Page, controls: ReportControls) {
  await page.addInitScript(
    ([key, value]) => sessionStorage.setItem(key, value),
    [STORAGE, JSON.stringify(controls)] as const,
  );
}

async function visit(page: Page, path: string, at: Date = NOW) {
  await page.clock.setFixedTime(at);
  await page.goto(path);
}

function reportCalls(page: Page): Request[] {
  const calls: Request[] = [];
  page.on("request", (request) => {
    if (/\/api\/events\/[^/]+\/tickets\/report/.test(request.url())) calls.push(request);
  });
  return calls;
}

const eventsTable = (page: Page) => page.getByRole("table", { name: "อีเวนต์" });
const eventCards = (page: Page) => page.getByRole("list", { name: "อีเวนต์" });
const eventRow = (page: Page, title: string) => eventsTable(page).getByRole("row").filter({ hasText: title });
const ticketButton = (page: Page, title: string) => page.getByLabel(`รายงานตั๋ว ${title}`, { exact: true });
const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const tile = (page: Page, label: string) => page.getByRole("listitem", { name: label, exact: true });
const buyers = (page: Page) => page.getByRole("table", { name: "ผู้ซื้อ", exact: true });
/** By phone: "คุณบี" is also inside "คุณบีม". */
const buyer = (page: Page, phone: string) => buyers(page).getByRole("row").filter({ hasText: phone });
const holds = (page: Page) => page.getByRole("region", { name: "การถือที่ + สลิป" });

const TILES = ["ขาย", "เข้างาน", "ยังไม่มา", "ค่าตั๋ว (รายได้อื่น)"] as const;

/** Value and detail of each tile, in tile order; null = no detail line to assert. */
async function expectTiles(page: Page, expected: ReadonlyArray<readonly [string, string | null]>) {
  for (const [index, [value, detail]] of expected.entries()) {
    const card = tile(page, TILES[index]!);
    await expect(card.getByText(value, { exact: true })).toBeVisible();
    if (detail !== null) await expect(card.getByText(detail, { exact: true })).toBeVisible();
  }
}

test.describe("AC 8 — รายงานตั๋ว button", () => {
  test("only on the published ticketed row, between รายงาน and แก้ไข", async ({ page }) => {
    await visit(page, "/pos/reservations/events");
    await expect(eventsTable(page)).toBeVisible();
    await expect(eventsTable(page).getByLabel(/^รายงานตั๋ว /)).toHaveCount(1);
    await expect(ticketButton(page, VINYL).locator("svg.lucide-ticket")).toBeVisible();
    const labels = await eventRow(page, VINYL)
      .locator("a[aria-label], button[aria-label]")
      .evaluateAll((controls) => controls.map((control) => control.getAttribute("aria-label")));
    expect(labels).toEqual([`รายงาน ${VINYL}`, `รายงานตั๋ว ${VINYL}`, `แก้ไข ${VINYL}`]);
    await page.screenshot({ path: `${PROOF}/AC8-events-ticket-report-button-1280.png` });

    // Vinyl Night vol.4 is ticketed but still a draft.
    await page.getByRole("group", { name: "ตัวกรองอีเวนต์" }).getByRole("button", { name: /^ร่าง/ }).click();
    await expect(eventRow(page, "Vinyl Night vol.4")).toBeVisible();
    await expect(eventsTable(page).getByLabel(/^รายงานตั๋ว /)).toHaveCount(0);
  });

  test("click opens the report", async ({ page }) => {
    await visit(page, "/pos/reservations/events");
    await expect(ticketButton(page, VINYL)).toBeVisible();
    await ticketButton(page, VINYL).click();
    await expect(page).toHaveURL(new RegExp(`${REPORT}$`));
    await expect(heading(page)).toHaveText(`ตั๋ว · ${VINYL}`);
  });

  test("390: the same button on the card", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await visit(page, "/pos/reservations/events");
    await expect(eventCards(page).getByLabel(/^รายงานตั๋ว /)).toHaveCount(1);
    await page.screenshot({ path: `${PROOF}/AC8-events-ticket-report-button-390.png` });
  });
});

test.describe("AC 9 — report of a started event", () => {
  test("header, tiles, buyers and the hold summary", async ({ page }) => {
    await visit(page, REPORT);
    await expect(page.getByRole("navigation", { name: "ตำแหน่งหน้า" })).toHaveText("การจอง › อีเวนต์ › รายงานตั๋ว");
    await expect(heading(page)).toHaveText(`ตั๋ว · ${VINYL}`);

    await expectTiles(page, [
      ["80", "จาก 80 ที่ · เต็ม"],
      ["73", "91.3 %"],
      ["7", null],
      ["฿22,500.00", "30 × ฿250.00 + 50 × ฿300.00"],
    ]);
    await expect(tile(page, "ขาย").locator('[data-tone="up"]')).toHaveText("จาก 80 ที่ · เต็ม");

    await expect(buyers(page).getByRole("columnheader")).toHaveText(["ผู้ซื้อ", "ใบ", "ชำระเมื่อ", "เข้างาน"]);
    await expect(buyer(page, "4421").getByRole("cell")).toHaveText([/คุณบี.*•••• 4421/, "2", "10 ธ.ค. 21:03", "1 / 2"]);
    await expect(buyer(page, "3380").getByRole("cell")).toHaveText([
      /คุณจอย.*•••• 3380/,
      "6",
      "5 ธ.ค. 09:15 · early bird",
      "6 / 6",
    ]);
    await expect(buyers(page).getByRole("row").filter({ hasText: "ลบแล้ว (PDPA)" })).toHaveCount(1);

    await expect(holds(page)).toContainText("ทั้งงาน");
    const lines = holds(page).getByRole("listitem");
    const expected = [
      ["ถือที่ทั้งหมด", "41"],
      ["ชำระแล้ว (รวมสลิปช้า 2)", "30 (80 ใบ)"],
      ["หมดเวลา ไม่ชำระ", "10"],
      ["ในนั้น สลิปช้า — ออกตั๋วได้", "2"],
      ["สลิปช้า — เต็ม (คืนเงินนอกระบบ)", "1"],
    ] as const;
    await expect(lines).toHaveCount(expected.length);
    for (const [index, [label, value]] of expected.entries()) {
      await expect(lines.nth(index).getByText(label, { exact: true })).toBeVisible();
      await expect(lines.nth(index).getByText(value, { exact: true })).toBeVisible();
    }

    // Beside the table on desktop.
    const table = (await buyers(page).boundingBox())!;
    const card = (await holds(page).boundingBox())!;
    expect(card.x).toBeGreaterThanOrEqual(table.x + table.width);
    await page.screenshot({ path: `${PROOF}/AC9-ticket-report-1280.png`, fullPage: true });
  });
});

test.describe("AC 10 — report states", () => {
  test("before the event starts", async ({ page }) => {
    await preset(page, { reportBefore: true });
    await visit(page, REPORT, EARLY);
    await expect(page.getByText("งานยังไม่เริ่ม", { exact: true })).toBeVisible();
    await expect(page.getByText("เช็กอินเริ่มนับเมื่อพนักงานตรวจตั๋วที่ประตู", { exact: true })).toBeVisible();
    await expectTiles(page, [
      ["80", "จาก 80 ที่ · เต็ม"],
      ["0", "ยังไม่เริ่ม"],
      ["80", null],
      ["฿22,500.00", null],
    ]);
    await expect(buyer(page, "4421").getByRole("cell").last()).toHaveText("0 / 2");
    await expect(buyer(page, "3380").getByRole("cell").last()).toHaveText("0 / 6");
    await page.screenshot({ path: `${PROOF}/AC10-ticket-report-before-event.png`, fullPage: true });
  });

  test("no sales: zero tiles and the empty hint", async ({ page }) => {
    await preset(page, { reportEmpty: true });
    await visit(page, REPORT);
    await expect(page.getByRole("heading", { name: "ยังไม่มีการขายตั๋ว" })).toBeVisible();
    await expect(
      page.getByText("เผยแพร่อีเวนต์แบบขายตั๋วแล้วแชร์ลิงก์หน้าเว็บ — ตั๋วที่ขายได้จะขึ้นที่นี่", { exact: true }),
    ).toBeVisible();
    await expectTiles(page, [
      ["0", "จาก 80 ที่"],
      ["0", "—"],
      ["0", "—"],
      ["฿0.00", "—"],
    ]);
    await expect(buyers(page)).toHaveCount(0);
    await expect(holds(page)).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC10-ticket-report-no-sales.png` });
  });

  test("pending: a labelled skeleton, then the report", async ({ page }) => {
    await preset(page, { reportDelayMs: 1500 });
    await visit(page, REPORT);
    const skeleton = page.getByLabel("กำลังโหลดรายงานตั๋ว", { exact: true });
    await expect(skeleton).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC10-ticket-report-loading.png` });
    await expect(tile(page, "ขาย")).toBeVisible();
    await expect(skeleton).toHaveCount(0);
  });

  test("500: the failure, no tiles, and a retry that works", async ({ page }) => {
    await preset(page, { reportStatus: 500 });
    await visit(page, REPORT);
    const failure = page.getByRole("alert").filter({ hasText: "โหลดรายงานตั๋วไม่สำเร็จ" });
    await expect(failure).toContainText("ตรวจการเชื่อมต่อแล้วลองอีกครั้ง · ตั๋วและการเช็กอินไม่หาย");
    await expect(tile(page, "ขาย")).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC10-ticket-report-error.png` });

    await page.evaluate((key) => sessionStorage.removeItem(key), STORAGE);
    await failure.getByRole("button", { name: "ลองอีกครั้ง" }).click();
    await expect(tile(page, "ขาย")).toBeVisible();
  });

  test("404: no ticket report for this event", async ({ page }) => {
    await preset(page, { reportStatus: 404 });
    await visit(page, REPORT);
    await expect(page.getByRole("heading", { name: "ไม่พบรายงานตั๋ว" })).toBeVisible();
    await expect(page.getByText("อีเวนต์นี้ไม่ได้ขายตั๋ว", { exact: true })).toBeVisible();
    await expect(tile(page, "ขาย")).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC10-ticket-report-not-found.png` });
  });

  test("staff: denied, no report request", async ({ page }) => {
    await asRole(page, "staff");
    const calls = reportCalls(page);
    await visit(page, REPORT);
    await expect(page.getByText("บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้")).toBeVisible();
    expect(calls).toEqual([]);
    await page.screenshot({ path: `${PROOF}/AC10-ticket-report-denied.png` });
  });
});

test.describe("AC 11 — report at 390", () => {
  test("2-column tiles, three columns, holds below, no sideways scroll", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await visit(page, REPORT);
    await expect(buyers(page).getByRole("columnheader")).toHaveText(["ผู้ซื้อ", "ใบ", "เข้างาน"]);

    const [sold, checkedIn, notArrived] = [
      (await tile(page, "ขาย").boundingBox())!,
      (await tile(page, "เข้างาน").boundingBox())!,
      (await tile(page, "ยังไม่มา").boundingBox())!,
    ];
    expect(checkedIn.y).toBe(sold.y);
    expect(notArrived.y).toBeGreaterThan(sold.y);
    const table = (await buyers(page).boundingBox())!;
    expect((await holds(page).boundingBox())!.y).toBeGreaterThanOrEqual(table.y + table.height);
    await expect.poll(() => page.locator("main").evaluate((main) => main.scrollWidth - main.clientWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${PROOF}/AC11-ticket-report-390.png`, fullPage: true });
  });
});
