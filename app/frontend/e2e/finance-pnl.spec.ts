import { expect, test, type Locator, type Page } from "@playwright/test";

// BRIEF-135 AC 1–5, 7, 8 — กำไรขาดทุน (P&L) on the MSW mocks (§6, P-6 board data). Clock: พฤ. 10 ธ.ค. 2569 10:00 Bangkok.
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

type PnlControl = { kind: "pnlMode"; mode: "loading" | "empty" | "error" | "noRecipe" | null };

const NOW = new Date("2026-12-10T03:00:00Z");
const PROOF = "../../.field-kit/proof";
const PNL_PATH = "/pos/reports/pnl";
const month = (date: string) => `${PNL_PATH}?period=month&date=${date}`;
const day = (date: string) => `${PNL_PATH}?period=day&date=${date}`;
const YEAR = `${PNL_PATH}?period=year&date=2026-01-01`;
const NOVEMBER = month("2026-11-01");

async function expectFinanceMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { finance?: unknown } }).__posMock?.finance))
    .toBe("object");
}

async function control(page: Page, value: PnlControl) {
  await expectFinanceMock(page);
  await page.evaluate(
    (arg) => (window as unknown as { __posMock: { finance: { control: (v: unknown) => void } } }).__posMock.finance.control(arg),
    value,
  );
}

/** Every GET of one P&L route, as its query string (purchasing-orders.spec.ts captureGets). */
function captureGets(page: Page, path: string): string[] {
  const searches: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.endsWith(path)) searches.push(url.search);
  });
  return searches;
}

async function at(page: Page, path: string) {
  await page.clock.setFixedTime(NOW);
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: "กำไรขาดทุน (P&L)" })).toBeVisible();
}

const main = (page: Page) => page.locator("main");
const hero = (page: Page) => page.getByRole("region", { name: "ตัวเลขหลัก", exact: true });
const cards = (page: Page) => page.getByRole("list", { name: "ตัวเลขประกอบ" }).getByRole("listitem");
const card = (page: Page, label: string) => cards(page).filter({ has: page.getByText(label, { exact: true }) });
const statement = (page: Page) => page.getByRole("table", { name: "งบกำไรขาดทุน" });
const line = (page: Page, name: RegExp) => statement(page).getByRole("row").filter({ has: page.getByRole("rowheader", { name }) });
const group = (page: Page, label: string) => statement(page).getByRole("button", { name: new RegExp(`^${label}`) });
const buckets = (page: Page) => page.getByRole("region", { name: "บรรทัดออเดอร์", exact: true });
const bucket = (page: Page, label: string) => buckets(page).getByRole("listitem").filter({ has: page.getByText(label, { exact: true }) });
const lossCard = (page: Page) => page.getByRole("region", { name: "สูญหาย", exact: true });
const units = (page: Page) => page.getByRole("radiogroup", { name: "ช่วงเวลา" });
const unit = (page: Page, label: string) => units(page).getByRole("radio", { name: label, exact: true });
const picker = (page: Page, label: string) => main(page).getByRole("button", { name: new RegExp(label) });
const button = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true });
const subNav = (page: Page) => page.getByRole("radiogroup", { name: "หน้า" });
const flip = (page: Page, name: string) => page.locator("label").filter({ has: page.getByRole("switch", { name, exact: true }) }).click();
const previousColumn = (page: Page, name: string) => statement(page).getByRole("columnheader", { name, exact: true });
const colorOf = (target: Locator) => target.evaluate((element) => getComputedStyle(element).color);
const fitsMain = (page: Page) => main(page).evaluate((element) => element.scrollWidth <= element.clientWidth);

async function choose(page: Page, label: string, option: string) {
  await picker(page, label).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

test.describe("AC 1 — a full month", () => {
  test("hero, cards, statement, buckets and loss of พ.ย. (pnl·1)", async ({ page }) => {
    const gets = captureGets(page, "/api/pnl");
    await at(page, NOVEMBER);

    await expect(hero(page)).toContainText("กำไรสุทธิ · พ.ย. 2569");
    await expect(hero(page)).toContainText("฿61,500");
    await expect(hero(page)).toContainText("+8.1 % vs ต.ค. ฿56,900");
    expect(gets).toContain("?period=month&date=2026-11-01");

    await expect(cards(page)).toHaveCount(4);
    await expect(card(page, "รายได้")).toContainText("฿412,000");
    await expect(card(page, "รายได้")).toContainText("+5.8 %");
    await expect(card(page, "รายได้")).not.toContainText("฿412,000.00");
    await expect(card(page, "ต้นทุนขาย")).toContainText("฿131,000");
    await expect(card(page, "ต้นทุนขาย")).toContainText("+5.6 %");
    await expect(card(page, "กำไรขั้นต้น")).toContainText("฿267,000");
    await expect(card(page, "กำไรขั้นต้น")).toContainText("64.8 % ของรายได้");
    await expect(card(page, "รายได้อื่น")).toContainText("฿40,000");
    await expect(card(page, "รายได้อื่น")).toContainText("+23.1 %");
    // A rise in cost is bad news: it must not look like a rise in revenue.
    expect(await colorOf(card(page, "ต้นทุนขาย").getByText("+5.6 %"))).not.toBe(await colorOf(card(page, "รายได้").getByText("+5.8 %")));

    await expect(statement(page).getByRole("rowheader")).toHaveCount(6);
    await expect(statement(page).getByRole("rowheader")).toContainText([
      "รายได้",
      "หัก ต้นทุนขาย",
      "กำไรขั้นต้น",
      "บวก รายได้อื่น",
      "หัก ค่าใช้จ่าย",
      "กำไรสุทธิ",
    ]);
    await expect(line(page, /^รายได้$/)).toContainText("฿412,000.00");
    await expect(line(page, /^หัก ต้นทุนขาย/)).toContainText("฿145,000.00");
    await expect(line(page, /^กำไรขั้นต้น$/)).toContainText("฿267,000.00");
    await expect(line(page, /^บวก รายได้อื่น/)).toContainText("฿40,000.00");
    await expect(line(page, /^หัก ค่าใช้จ่าย/)).toContainText("฿245,500.00");
    await expect(line(page, /^กำไรสุทธิ$/)).toContainText("฿61,500.00");

    await expect(buckets(page).getByRole("listitem")).toHaveCount(4);
    for (const [label, lines, cost] of [
      ["ขาย", "1,820 บรรทัด", "฿131,000.00"],
      ["คอมพ์", "34 บรรทัด", "฿4,200.00"],
      ["ของเสีย", "12 บรรทัด", "฿3,600.00"],
      ["คืน", "21 บรรทัด", "฿0.00"],
    ] as const) {
      await expect(bucket(page, label)).toContainText(lines);
      await expect(bucket(page, label)).toContainText(cost);
    }

    await expect(lossCard(page)).toContainText("฿6,200.00");
    await expect(lossCard(page).getByRole("link", { name: "ดูหน้าสูญหาย ›" })).toHaveAttribute("href", "/pos/stock/loss");
    await page.screenshot({ path: `${PROOF}/AC1-pnl-month.png`, fullPage: true });
  });
});

test.describe("AC 2 — running and other periods", () => {
  test("running month (pnl·2)", async ({ page }) => {
    await at(page, month("2026-12-01"));
    await expect(main(page).getByText("เดือนนี้ยังไม่สิ้นสุด", { exact: true })).toBeVisible();
    await expect(main(page)).toContainText("เทียบกับ พ.ย. วันที่ 1–10 (ช่วงเดียวกัน)");
    await expect(main(page)).toContainText("เดือนนี้ยังไม่สิ้นสุด — ข้อมูลถึง 10 ธ.ค.");
    await expect(hero(page)).toContainText("฿51,010");
    await expect(hero(page)).toContainText("+1.4 % vs พ.ย. 1–10 ฿50,310");
    await page.screenshot({ path: `${PROOF}/AC2-pnl-running-month.png`, fullPage: true });
  });

  test("a past day: gross profit headline, no net profit (pnl·3)", async ({ page }) => {
    await at(page, day("2026-12-09"));
    await expect(hero(page)).toContainText("กำไรขั้นต้น · พ. 9 ธ.ค.");
    await expect(hero(page)).toContainText("฿9,290");
    await expect(hero(page)).toContainText("+10.9 % vs พ. 2 ธ.ค. ฿8,380");
    await expect(card(page, "รายได้อื่น (วันนั้น)")).toContainText("฿300");
    await expect(card(page, "ค่าใช้จ่ายลงวันที่ (วันนั้น)")).toContainText("฿240");
    await expect(line(page, /^กำไรสุทธิ$/)).toHaveCount(0);
    await expect(main(page)).not.toContainText("ยังไม่สิ้นสุด");
    await page.screenshot({ path: `${PROOF}/AC2-pnl-day.png`, fullPage: true });
  });

  test("today (pnl·4)", async ({ page }) => {
    await at(page, day("2026-12-10"));
    await expect(main(page).getByText("วันนี้ยังไม่สิ้นสุด", { exact: true })).toBeVisible();
    await expect(main(page)).toContainText("เทียบกับ พฤ. 3 ธ.ค. ถึง 10:00");
    await expect(hero(page)).toContainText("฿6,220");
    await expect(hero(page)).toContainText("+7.2 % vs พฤ. 3 ธ.ค. ฿5,800");
    await page.screenshot({ path: `${PROOF}/AC2-pnl-today.png`, fullPage: true });
  });

  test("the running year: 12 months, December dashed (pnl·5)", async ({ page }) => {
    await at(page, YEAR);
    await expect(hero(page)).toContainText("฿585,510");
    await expect(hero(page)).toContainText("+33.5 % vs 2568 ฿438,700");
    await expect(main(page)).toContainText("เทียบกับ 1 ม.ค.–10 ธ.ค. 2568");
    const chart = page.getByRole("region", { name: "กำไรสุทธิรายเดือน" });
    const bars = chart.getByTestId("pnl-bar");
    await expect(bars).toHaveCount(12);
    await expect(bars.last()).toHaveAttribute("stroke-dasharray", /\d/);
    await expect(bars.first()).not.toHaveAttribute("stroke-dasharray", /\d/);
    await expect(chart.getByText("48.0k", { exact: true })).toBeVisible();
    await expect(chart.getByText("51.0k", { exact: true })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC2-pnl-year.png`, fullPage: true });
  });

  test("unit, prev / next, jump and picker move the period; requests carry its date", async ({ page }) => {
    const gets = captureGets(page, "/api/pnl");
    await at(page, NOVEMBER);
    await expect(unit(page, "เดือน")).toHaveAttribute("aria-checked", "true");

    await picker(page, "เลือกเดือน").click();
    await expect(page.getByRole("option")).toHaveCount(13);
    await page.getByRole("option", { name: "ต.ค. 2569", exact: true }).click();
    await expect(page).toHaveURL(/period=month&date=2026-10-01$/);
    await button(page, "เดือนถัดไป").click();
    await expect(page).toHaveURL(/period=month&date=2026-11-01$/);
    await button(page, "เดือนก่อน").click();
    await expect(page).toHaveURL(/period=month&date=2026-10-01$/);
    await button(page, "เดือนนี้").click();
    await expect(page).toHaveURL(/period=month&date=2026-12-01$/);
    await expect(button(page, "เดือนนี้")).toBeDisabled();
    await expect(button(page, "เดือนถัดไป")).toBeDisabled();

    await unit(page, "วัน").click();
    await expect(page).toHaveURL(/period=day&date=2026-12-10$/);
    await expect(button(page, "วันถัดไป")).toBeDisabled();
    await button(page, "วันก่อน").click();
    await expect(page).toHaveURL(/period=day&date=2026-12-09$/);
    await picker(page, "เลือกวัน").click();
    await expect(page.getByRole("option")).toHaveCount(31);
    await page.getByRole("option", { name: "พฤ. 10 ธ.ค. (วันนี้)", exact: true }).click();
    await expect(page).toHaveURL(/period=day&date=2026-12-10$/);

    await unit(page, "ปี").click();
    await expect(page).toHaveURL(/period=year&date=2026-01-01$/);
    await picker(page, "เลือกปี").click();
    await expect(page.getByRole("option")).toHaveText(["2569 (ปีนี้)", "2568", "2567"]);
    await page.getByRole("option", { name: "2568", exact: true }).click();
    await expect(page).toHaveURL(/period=year&date=2025-01-01$/);
    await button(page, "ปีนี้").click();
    await expect(page).toHaveURL(/period=year&date=2026-01-01$/);

    await unit(page, "เดือน").click();
    await expect(page).toHaveURL(/period=month&date=2026-12-01$/);

    for (const query of [
      "?period=month&date=2026-10-01",
      "?period=month&date=2026-12-01",
      "?period=day&date=2026-12-10",
      "?period=day&date=2026-12-09",
      "?period=year&date=2026-01-01",
      "?period=year&date=2025-01-01",
    ]) {
      expect(gets).toContain(query);
    }
  });

  test("P-8: ?month= opens that month, and the expense pages receive the period's month", async ({ page }) => {
    await at(page, `${PNL_PATH}?month=2026-11`);
    await expect(hero(page)).toContainText("กำไรสุทธิ · พ.ย. 2569");
    await choose(page, "เลือกเดือน", "ต.ค. 2569");
    await subNav(page).getByRole("radio", { name: "ค่าใช้จ่าย", exact: true }).click();
    await expect(page).toHaveURL(/\/pos\/reports\/pnl\/expenses\?month=2026-10$/);
  });
});

test.describe("AC 3 — lines without a cost", () => {
  test("warning with the link to กำไรต่อเมนู of the same period (pnl·6)", async ({ page }) => {
    await at(page, month("2026-10-01"));
    await control(page, { kind: "pnlMode", mode: "noRecipe" });
    await choose(page, "เลือกเดือน", "พ.ย. 2569");
    await expect(main(page)).toContainText("1 รายการไม่มีต้นทุน — ต้นทุนขายอาจต่ำกว่าจริง");
    await expect(main(page).getByRole("link", { name: "ดูกำไรต่อเมนู ›" })).toHaveAttribute(
      "href",
      "/pos/reports/pnl/items?period=month&date=2026-11-01",
    );
    await page.screenshot({ path: `${PROOF}/AC3-pnl-no-recipe.png`, fullPage: true });
  });
});

test.describe("AC 4 — loading, error and empty", () => {
  test("skeleton, then the figures (pnl·7)", async ({ page }) => {
    await at(page, month("2026-10-01"));
    await control(page, { kind: "pnlMode", mode: "loading" });
    await choose(page, "เลือกเดือน", "พ.ย. 2569");
    await expect(page.getByRole("status", { name: "กำลังโหลด P&L" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC4-pnl-loading.png`, fullPage: true });
    await control(page, { kind: "pnlMode", mode: null });
    await expect(hero(page)).toContainText("฿61,500");
    await expect(page.getByRole("status", { name: "กำลังโหลด P&L" })).toHaveCount(0);
  });

  test("error, then ลองอีกครั้ง refetches (pnl·8)", async ({ page }) => {
    const gets = captureGets(page, "/api/pnl");
    await at(page, month("2026-10-01"));
    await control(page, { kind: "pnlMode", mode: "error" });
    await choose(page, "เลือกเดือน", "พ.ย. 2569");
    await expect(main(page).getByRole("alert")).toContainText("โหลด P&L ไม่สำเร็จ");
    await page.screenshot({ path: `${PROOF}/AC4-pnl-error.png`, fullPage: true });
    const before = gets.length;
    await control(page, { kind: "pnlMode", mode: null });
    await button(page, "ลองอีกครั้ง").click();
    await expect(hero(page)).toContainText("฿61,500");
    expect(gets.length).toBeGreaterThan(before);
  });

  test("empty state per unit (pnl·9)", async ({ page }) => {
    await at(page, NOVEMBER);
    await expect(hero(page)).toContainText("฿61,500");
    await control(page, { kind: "pnlMode", mode: "empty" });
    await choose(page, "เลือกเดือน", "ต.ค. 2569");
    await expect(main(page).getByRole("heading", { name: "ยังไม่มีข้อมูลเดือนนี้" })).toBeVisible();
    await expect(main(page)).toContainText("ร้านยังไม่มีออเดอร์หรือค่าใช้จ่ายในเดือนที่เลือก — เลือกเดือนที่เปิดร้านแล้ว");
    await expect(hero(page)).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC4-pnl-empty.png`, fullPage: true });

    await unit(page, "วัน").click();
    await expect(main(page).getByRole("heading", { name: "ยังไม่มีข้อมูลวันที่เลือก" })).toBeVisible();
    await expect(main(page)).toContainText("ร้านยังไม่มีออเดอร์หรือค่าใช้จ่ายในวันที่เลือก — เลือกวันที่เปิดร้านแล้ว");
    await unit(page, "ปี").click();
    await expect(main(page).getByRole("heading", { name: "ยังไม่มีข้อมูลปีที่เลือก" })).toBeVisible();
    await expect(main(page)).toContainText("ร้านยังไม่มีออเดอร์หรือค่าใช้จ่ายในปีที่เลือก — เลือกปีที่เปิดร้านแล้ว");
  });
});

test.describe("AC 5 — 1024 and 390", () => {
  test("1024: the cards sit 2×2 (pnl·10)", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await at(page, NOVEMBER);
    await expect(cards(page)).toHaveCount(4);
    const boxes = await cards(page).evaluateAll((items) =>
      items.map((item) => ({ x: item.getBoundingClientRect().x, y: item.getBoundingClientRect().y })),
    );
    expect(new Set(boxes.map((box) => Math.round(box.x))).size).toBe(2);
    expect(new Set(boxes.map((box) => Math.round(box.y))).size).toBe(2);
    expect(await fitsMain(page)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC5-pnl-1024.png`, fullPage: true });
  });

  test("390: phone list, Δ % under the amount, Select sub-nav (phone·1)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await at(page, NOVEMBER);
    await expect(line(page, /^รายได้$/)).toContainText("฿412,000.00");
    await expect(previousColumn(page, "ต.ค. 2569")).toHaveCount(0);
    await expect(page.getByRole("switch", { name: "แสดงยอดเดือนก่อน" })).toBeHidden();
    const amount = await line(page, /^รายได้$/).getByText("฿412,000.00").boundingBox();
    const delta = await line(page, /^รายได้$/).getByText("+5.8 %").filter({ visible: true }).boundingBox();
    expect(amount && delta && delta.y >= amount.y + amount.height - 1).toBe(true);
    await expect(subNav(page)).toHaveCount(0);
    await expect(main(page).getByRole("button", { name: /หน้า/ })).toBeVisible();
    await expect(main(page).getByRole("link", { name: "ดูกำไรต่อเมนู", exact: true })).toBeHidden();
    expect(await fitsMain(page)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC5-pnl-390-month.png`, fullPage: true });
  });

  for (const [name, path, figure] of [
    ["day", day("2026-12-09"), "฿9,290"],
    ["year", YEAR, "฿585,510"],
  ] as const) {
    test(`390: ${name} view fits (phone·${name === "day" ? 2 : 3})`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await at(page, path);
      await expect(hero(page)).toContainText(figure);
      expect(await fitsMain(page)).toBe(true);
      await page.screenshot({ path: `${PROOF}/AC5-pnl-390-${name}.png`, fullPage: true });
    });
  }

  test("390: an open group (phone·8)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await at(page, NOVEMBER);
    await group(page, "หัก ค่าใช้จ่าย").click();
    await expect(line(page, /^ค่าเช่า/)).toContainText("฿25,000.00");
    expect(await fitsMain(page)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC5-pnl-390-open-group.png`, fullPage: true });
  });
});

test.describe("AC 7 — no finance:manage", () => {
  test("both pages show Forbidden and no /api/pnl request is made", async ({ page }) => {
    const calls: string[] = [];
    page.on("request", (request) => {
      if (/\/api\/pnl/.test(request.url())) calls.push(request.url());
    });
    await page.clock.setFixedTime(NOW);
    await page.goto("/pos/reports");
    await expect(page.getByRole("heading", { level: 1, name: "รายงาน" })).toBeVisible();
    await page.evaluate(() => (window as unknown as { __posMock: { setRole: (role: string) => void } }).__posMock.setRole("no_finance"));

    for (const path of [NOVEMBER, "/pos/reports/pnl/items"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "ไม่มีสิทธิ์" })).toBeVisible();
    }
    await page.screenshot({ path: `${PROOF}/AC7-pnl-denied.png` });
    expect(calls).toEqual([]);
  });
});

test.describe("AC 8 — statement groups and the compare switch", () => {
  test("groups start closed and open to their lines (pnl·12–13)", async ({ page }) => {
    await at(page, NOVEMBER);
    for (const label of ["หัก ต้นทุนขาย", "บวก รายได้อื่น", "หัก ค่าใช้จ่าย"]) {
      await expect(group(page, label)).toHaveAttribute("aria-expanded", "false");
    }
    await expect(line(page, /^คอมพ์/)).toHaveCount(0);

    await group(page, "หัก ต้นทุนขาย").click();
    await expect(group(page, "หัก ต้นทุนขาย")).toHaveAttribute("aria-expanded", "true");
    await expect(line(page, /^ต้นทุนขาย \(ขาย\)/)).toContainText("฿131,000.00");
    await expect(line(page, /^คอมพ์/)).toContainText("฿4,200.00");
    await expect(line(page, /^ของเสีย/)).toContainText("฿3,600.00");
    await expect(line(page, /^สูญหาย/)).toContainText("฿6,200.00");
    await expect(line(page, /^สูญหาย/).getByRole("link", { name: "ดูหน้าสูญหาย ›" })).toHaveAttribute("href", "/pos/stock/loss");

    const beforeIncome = await statement(page).getByRole("row").count();
    await group(page, "บวก รายได้อื่น").click();
    await expect(group(page, "บวก รายได้อื่น")).toHaveAttribute("aria-expanded", "true");
    await expect(statement(page).getByRole("row")).toHaveCount(beforeIncome);

    await group(page, "หัก ค่าใช้จ่าย").click();
    // API order: largest first (BRIEF-131 P-10, pnl-figures.ts expensesByCategory).
    const categories = [
      ["ค่าแรง", "฿152,000.00"],
      ["ค่าเช่า", "฿25,000.00"],
      ["ค่านักดนตรี", "฿24,000.00"],
      ["ค่าน้ำค่าไฟ", "฿18,400.00"],
      ["อื่นๆ", "฿15,000.00"],
      ["วัตถุดิบไม่นับสต็อก", "฿7,600.00"],
      ["ค่าซ่อม", "฿3,500.00"],
    ] as const;
    const opened = statement(page).getByRole("row").filter({ has: page.getByRole("link", { name: "ดูรายการ ›" }) });
    await expect(opened).toHaveCount(categories.length);
    await expect(opened.getByRole("rowheader")).toContainText(categories.map(([name]) => name));
    for (const [index, [, amount]] of categories.entries()) {
      await expect(opened.nth(index)).toContainText(amount);
      await expect(opened.nth(index).getByRole("link", { name: "ดูรายการ ›" })).toHaveAttribute(
        "href",
        "/pos/reports/pnl/expenses?month=2026-11",
      );
    }
    await page.screenshot({ path: `${PROOF}/AC8-pnl-groups-open.png`, fullPage: true });
  });

  test("the previous column is behind the switch (pnl·14)", async ({ page }) => {
    await at(page, NOVEMBER);
    await expect(page.getByRole("switch", { name: "แสดงยอดเดือนก่อน" })).not.toBeChecked();
    await expect(previousColumn(page, "ต.ค. 2569")).toHaveCount(0);

    await flip(page, "แสดงยอดเดือนก่อน");
    await expect(previousColumn(page, "ต.ค. 2569")).toBeVisible();
    await expect(line(page, /^รายได้$/)).toContainText("฿389,500.00");
    await group(page, "หัก ค่าใช้จ่าย").click();
    // ค่าซ่อม has no amount last month: ฿0.00 and "ใหม่" (P-10).
    await expect(line(page, /^ค่าซ่อม/)).toContainText("฿0.00");
    await expect(line(page, /^ค่าซ่อม/)).toContainText("ใหม่");
    await page.screenshot({ path: `${PROOF}/AC8-pnl-compare.png`, fullPage: true });

    await flip(page, "แสดงยอดเดือนก่อน");
    await expect(previousColumn(page, "ต.ค. 2569")).toHaveCount(0);

    await unit(page, "วัน").click();
    await expect(page.getByRole("switch", { name: "แสดงยอดสัปดาห์ก่อน" })).not.toBeChecked();
    await unit(page, "ปี").click();
    await expect(page.getByRole("switch", { name: "แสดงยอดปีก่อน" })).not.toBeChecked();
  });
});
