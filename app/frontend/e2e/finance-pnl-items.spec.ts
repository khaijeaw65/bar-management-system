import { expect, test, type Page } from "@playwright/test";

// BRIEF-135 AC 6 — กำไรต่อเมนู on the MSW mocks (§6, P-5 board data). Clock: พฤ. 10 ธ.ค. 2569 10:00 Bangkok.
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

type ItemsControl = { kind: "itemsMode"; mode: "empty" | "long" | null };

const NOW = new Date("2026-12-10T03:00:00Z");
const PROOF = "../../.field-kit/proof";
const ITEMS_PATH = "/pos/reports/pnl/items";
const NOVEMBER = `${ITEMS_PATH}?period=month&date=2026-11-01`;
const BEER = "ซิงห์ (ขวด)";
const LONG_BEER = "ซิงห์ ขวดใหญ่ 620 ml (ขายเป็นขวด เสิร์ฟพร้อมน้ำแข็งและแก้ว)";
const FOOTNOTE = "รวมทุกเมนู = รายได้และต้นทุนขายในหน้า P&L ช่วงเดียวกัน";

/** name, sold, revenue, cost per glass, profit, margin — the board's พ.ย. rows, profit first (API order). */
const ROWS = [
  ["Jameson Highball", "420", "฿92,400.00", "฿63.80", "฿65,604.00", "71.0 %"],
  ["Jim Beam Highball", "380", "฿76,000.00", "฿55.00", "฿55,100.00", "72.5 %"],
  ["Aperol Spritz", "160", "฿41,600.00", "฿88.40", "฿27,456.00", "66.0 %"],
  ["Old Fashioned (Bulleit)", "140", "฿39,200.00", "฿98.00", "฿25,480.00", "65.0 %"],
  ["Negroni", "110", "฿30,800.00", "฿112.00", "฿18,480.00", "60.0 %"],
  [BEER, "300", "฿36,000.00", "฿62.00", "฿17,400.00", "48.3 %"],
  ["หมูยอทอด", "90", "฿13,500.00", "—", "—", "—"],
] as const;
const BY_MARGIN = ["Jim Beam Highball", "Jameson Highball", "Aperol Spritz", "Old Fashioned (Bulleit)", "Negroni", BEER, "หมูยอทอด"];

async function expectFinanceMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { finance?: unknown } }).__posMock?.finance))
    .toBe("object");
}

async function control(page: Page, value: ItemsControl) {
  await expectFinanceMock(page);
  await page.evaluate(
    (arg) => (window as unknown as { __posMock: { finance: { control: (v: unknown) => void } } }).__posMock.finance.control(arg),
    value,
  );
}

function captureGets(page: Page, path: string): string[] {
  const searches: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.endsWith(path)) searches.push(url.search);
  });
  return searches;
}

const main = (page: Page) => page.locator("main");
const table = (page: Page) => page.getByRole("table", { name: "กำไรต่อเมนู" });
const names = (page: Page) => table(page).getByRole("rowheader");
const row = (page: Page, name: string) =>
  table(page).getByRole("row").filter({ has: page.getByRole("rowheader", { name: new RegExp(`^${name.replace(/[()]/g, "\\$&")}`) }) });
const chips = (page: Page) => page.getByRole("group", { name: "กรองสูตร" });
const chip = (page: Page, label: string) => chips(page).getByRole("button", { name: new RegExp(`^${label}`) });
const sort = (page: Page, label: string) =>
  page.getByRole("radiogroup", { name: "เรียงตาม" }).getByRole("radio", { name: label, exact: true });
const unit = (page: Page, label: string) =>
  page.getByRole("radiogroup", { name: "ช่วงเวลา" }).getByRole("radio", { name: label, exact: true });
const button = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true });
const subNav = (page: Page) => page.getByRole("radiogroup", { name: "หน้า" });

async function at(page: Page, path: string) {
  await page.clock.setFixedTime(NOW);
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: "กำไรต่อเมนู" })).toBeVisible();
}

test.describe("AC 6 — margin per item", () => {
  test("the month's rows in API order, with their figures (items·1)", async ({ page }) => {
    const gets = captureGets(page, "/api/pnl/items");
    await at(page, NOVEMBER);
    await expect(names(page)).toContainText(ROWS.map(([name]) => name));
    await expect(names(page)).toHaveCount(ROWS.length);
    expect(gets).toContain("?period=month&date=2026-11-01");
    for (const [name, ...figures] of ROWS) {
      await expect(row(page, name).getByRole("cell")).toHaveText(figures);
    }
    await expect(main(page)).toContainText(`แสดง 7 จาก 7 เมนูที่ขายในพ.ย. 2569 · ${FOOTNOTE}`);
    await page.screenshot({ path: `${PROOF}/AC6-items-profit.png`, fullPage: true });
  });

  test("sort by margin %, nulls last (items·2)", async ({ page }) => {
    await at(page, NOVEMBER);
    await expect(sort(page, "กำไรรวม")).toHaveAttribute("aria-checked", "true");
    await sort(page, "margin %").click();
    await expect(names(page)).toContainText(BY_MARGIN);
    await page.screenshot({ path: `${PROOF}/AC6-items-margin.png`, fullPage: true });
  });

  test("chips count the rows and filter them; no-recipe item (items·3)", async ({ page }) => {
    const gets = captureGets(page, "/api/pnl/items");
    await at(page, NOVEMBER);
    await expect(chip(page, "ทั้งหมด")).toContainText("7");
    await expect(chip(page, "มีสูตร")).toContainText("6");
    await expect(chip(page, "ไม่มีสูตร")).toContainText("1");
    const before = gets.length;

    await chip(page, "ไม่มีสูตร").click();
    await expect(chip(page, "ไม่มีสูตร")).toHaveAttribute("aria-pressed", "true");
    await expect(names(page)).toHaveCount(1);
    await expect(row(page, "หมูยอทอด").getByRole("rowheader")).toContainText("ไม่มีสูตร");
    await expect(row(page, "หมูยอทอด").getByRole("cell")).toHaveText(["90", "฿13,500.00", "—", "—", "—"]);
    await expect(main(page)).toContainText("แสดง 1 จาก 7 เมนูที่ขายในพ.ย. 2569");
    await page.screenshot({ path: `${PROOF}/AC6-items-no-recipe.png`, fullPage: true });

    await chip(page, "มีสูตร").click();
    await expect(names(page)).toHaveCount(6);
    expect(gets.length).toBe(before);
  });

  test("day, running month and year re-request and rescale (items·4–6)", async ({ page }) => {
    const gets = captureGets(page, "/api/pnl/items");
    await at(page, NOVEMBER);
    await expect(names(page)).toHaveCount(7);

    await button(page, "เดือนนี้").click();
    await expect(row(page, "Jameson Highball").getByRole("cell").first()).toHaveText("139");
    await expect(main(page)).toContainText("เมนูที่ขายในธ.ค. (ถึงวันนี้)");

    await unit(page, "วัน").click();
    await expect(row(page, "Jameson Highball").getByRole("cell").first()).toHaveText("17");
    await expect(row(page, "Jameson Highball")).toContainText("฿3,740.00");
    await expect(main(page)).toContainText("เมนูที่ขายในวันนี้ (ถึง 10:00)");
    await button(page, "วันก่อน").click();
    await expect(main(page)).toContainText("เมนูที่ขายในพ. 9 ธ.ค.");
    await page.screenshot({ path: `${PROOF}/AC6-items-day.png`, fullPage: true });

    await unit(page, "ปี").click();
    await expect(row(page, "Jameson Highball").getByRole("cell").first()).toHaveText("4,620");
    await expect(row(page, "Jameson Highball")).toContainText("฿1,016,400.00");
    await expect(main(page)).toContainText("เมนูที่ขายในปี 2569 (ถึง 10 ธ.ค.)");

    for (const query of [
      "?period=month&date=2026-12-01",
      "?period=day&date=2026-12-10",
      "?period=day&date=2026-12-09",
      "?period=year&date=2026-01-01",
    ]) {
      expect(gets).toContain(query);
    }
  });

  test("no items sold (items·7)", async ({ page }) => {
    await at(page, NOVEMBER);
    await expect(names(page)).toHaveCount(7);
    await control(page, { kind: "itemsMode", mode: "empty" });
    await button(page, "เดือนนี้").click();
    await expect(main(page).getByRole("heading", { name: "ไม่มีเมนูที่ขายในช่วงนี้" })).toBeVisible();
    await expect(main(page)).toContainText("เลือกช่วงอื่น หรือดูหน้า P&L");
    await expect(table(page)).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC6-items-empty.png`, fullPage: true });
  });

  test("a long name truncates and leaves the figures in place (items·8)", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await at(page, `${ITEMS_PATH}?period=month&date=2026-12-01`);
    await expect(names(page)).toHaveCount(7);
    await control(page, { kind: "itemsMode", mode: "long" });
    await button(page, "เดือนก่อน").click();
    await expect(row(page, LONG_BEER)).toBeVisible();
    await expect(row(page, LONG_BEER).getByRole("cell").last()).toHaveText("48.3 %");
    const long = await row(page, LONG_BEER).boundingBox();
    const short = await row(page, "Jameson Highball").boundingBox();
    expect(long && short && Math.abs(long.height - short.height) <= 1).toBe(true);
    expect(await main(page).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC6-items-long.png`, fullPage: true });
  });

  test("P&L opens it with the same period, and the sub-nav goes back with it", async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await page.goto("/pos/reports/pnl?period=day&date=2026-12-09");
    await expect(page.getByRole("heading", { level: 1, name: "กำไรขาดทุน (P&L)" })).toBeVisible();
    await main(page).getByRole("link", { name: "ดูกำไรต่อเมนู", exact: true }).click();
    await expect(page).toHaveURL(/\/pos\/reports\/pnl\/items\?period=day&date=2026-12-09$/);
    await expect(page.getByRole("heading", { level: 1, name: "กำไรต่อเมนู" })).toBeVisible();
    await expect(subNav(page).getByRole("radio", { name: "กำไรต่อเมนู", exact: true })).toHaveAttribute("aria-checked", "true");
    await subNav(page).getByRole("radio", { name: "P&L", exact: true }).click();
    await expect(page).toHaveURL(/\/pos\/reports\/pnl\?period=day&date=2026-12-09$/);
    await expect(subNav(page).getByRole("radio", { name: "P&L", exact: true })).toHaveAttribute("aria-checked", "true");
  });

  test("390: name, sold, profit and margin (phone·4)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await at(page, NOVEMBER);
    await expect(names(page)).toHaveCount(7);
    await expect(table(page).getByRole("columnheader")).toHaveText(["เมนู", "ขาย (แก้ว)", "กำไรรวม", "margin"]);
    expect(await main(page).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC6-items-390.png`, fullPage: true });
  });
});
