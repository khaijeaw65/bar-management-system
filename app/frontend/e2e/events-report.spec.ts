import { expect, test, type Page } from "@playwright/test";

// BRIEF-115 AC 1–10 — event night report on the MSW mocks (§6 fixtures). Clock: พฤ. 10 ธ.ค. 2569 18:00 Bangkok.
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

type ReportMode = "noBaseline" | "error" | "delay" | null;

const EVENING = new Date("2026-12-10T11:00:00Z");
/** 22:00: Acoustic Thursday is running. */
const LATE = new Date("2026-12-10T15:00:00Z");
const PROOF = "../../.field-kit/proof";
const eventId = (n: number) => `e1000000-0000-4000-8000-00000000000${n}`;

const ACOUSTIC = "Acoustic Thursday — Fon & Pete";
const JAZZ = "Live jazz — Somchai Trio";
const HALLOWEEN = "Halloween Night";
const SKIP_EARLY = "ข้าม (ก่อนเริ่มขาย)";

const reportPath = (n: number) => `/pos/reservations/events/${eventId(n)}/report`;
const reportUrl = (n: number) => new RegExp(`${reportPath(n)}$`);
const LIST_URL = /\/pos\/reservations\/events$/;

async function visit(page: Page, path: string, at: Date = EVENING) {
  await page.clock.setFixedTime(at);
  await page.goto(path);
}

async function control(page: Page, mode: ReportMode) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { events?: unknown } }).__posMock?.events))
    .toBe("object");
  await page.evaluate(
    (arg) =>
      (window as unknown as { __posMock: { events: { control: (v: unknown) => void } } }).__posMock.events.control({
        kind: "reportMode",
        mode: arg,
      }),
    mode,
  );
}

const table = (page: Page) => page.getByRole("table", { name: "อีเวนต์" });
const cards = (page: Page) => page.getByRole("list", { name: "อีเวนต์" });
const row = (page: Page, title: string) => table(page).getByRole("row").filter({ hasText: title });
const chip = (page: Page, label: RegExp) => page.getByRole("group", { name: "ตัวกรองอีเวนต์" }).getByRole("button", { name: label });
const reportButton = (page: Page, title: string) => page.getByLabel(`รายงาน ${title}`, { exact: true });

const tiles = (page: Page) => page.getByRole("list", { name: "ตัวเลขช่วงงาน" }).getByRole("listitem");
const toned = (page: Page, index: number, tone: "up" | "down") => tiles(page).nth(index).locator(`[data-tone="${tone}"]`);
const weekRows = (page: Page) => page.getByRole("table", { name: "สัปดาห์ฐานเทียบ" }).getByRole("row");
const sumRows = (page: Page) => page.getByRole("table", { name: "สรุป" }).getByRole("row");
const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const alert = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });
const busy = (page: Page) => page.locator('main [aria-busy="true"]');

async function expectTexts(rows: ReturnType<typeof weekRows>, expected: ReadonlyArray<readonly string[]>) {
  await expect(rows).toHaveCount(expected.length);
  for (const [index, parts] of expected.entries()) {
    for (const part of parts) await expect(rows.nth(index)).toContainText(part);
  }
}

/** The list at the given clock, loaded: a missing button fails here, not on a later click. */
async function openList(page: Page, at: Date = EVENING) {
  await visit(page, "/pos/reservations/events", at);
  await expect(table(page)).toBeVisible();
}

/** The mock switch is set on the list, then the report opens by client navigation so the switch survives. */
async function openJazzWith(page: Page, mode: ReportMode) {
  await openList(page);
  await control(page, mode);
  await expect(reportButton(page, JAZZ)).toBeVisible();
  await reportButton(page, JAZZ).click();
  await expect(page).toHaveURL(reportUrl(6));
}

test.describe("AC 1 — รายงาน button", () => {
  test("18:00: only the ended published events have it, on rows", async ({ page }) => {
    await openList(page);
    await expect(table(page).getByLabel(/^รายงาน /)).toHaveCount(1);
    await expect(reportButton(page, JAZZ)).toBeVisible();
    await expect(reportButton(page, JAZZ).locator("svg.lucide-chart-column")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC1-events-report-button-1280.png` });

    await chip(page, /^ร่าง/).click();
    await expect(table(page).getByLabel(/^รายงาน /)).toHaveCount(0);

    await chip(page, /^จบแล้ว/).click();
    await expect(table(page).getByLabel(/^รายงาน /)).toHaveCount(2);
    await expect(reportButton(page, JAZZ)).toBeVisible();
    await expect(reportButton(page, HALLOWEEN)).toBeVisible();
  });

  test("18:00: click opens the report", async ({ page }) => {
    await openList(page);
    await expect(reportButton(page, JAZZ)).toBeVisible();
    await reportButton(page, JAZZ).click();
    await expect(page).toHaveURL(reportUrl(6));
  });

  test("22:00: the running event has รายงาน and แก้ไข", async ({ page }) => {
    await openList(page, LATE);
    await expect(row(page, ACOUSTIC).getByLabel(`รายงาน ${ACOUSTIC}`, { exact: true })).toBeVisible();
    await expect(row(page, ACOUSTIC).getByLabel(`แก้ไข ${ACOUSTIC}`, { exact: true })).toBeVisible();
    await expect(table(page).getByLabel(/^รายงาน /)).toHaveCount(2);
    await page.screenshot({ path: `${PROOF}/AC1-events-running-row.png` });
  });

  test("390: the same button on the card", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1000 });
    await visit(page, "/pos/reservations/events");
    await expect(cards(page)).toBeVisible();
    await expect(cards(page).getByLabel(/^รายงาน /)).toHaveCount(1);
    await page.screenshot({ path: `${PROOF}/AC1-events-report-button-390.png` });
    await reportButton(page, JAZZ).click();
    await expect(page).toHaveURL(reportUrl(6));
  });
});

test.describe("AC 2–3 — ended event, 4 normal weeks", () => {
  test("header, tiles, weeks and summary", async ({ page }) => {
    await visit(page, reportPath(6));
    await expect(page.getByRole("navigation", { name: "ตำแหน่งหน้า" })).toHaveText("การจอง › อีเวนต์ › รายงาน");
    await expect(heading(page)).toHaveText(`รายงาน · ${JAZZ} ศ. 4 ธ.ค.`);

    await expectTexts(tiles(page), [
      ["ยอดช่วงงาน", "฿38,400.00", "ศ. 4 ธ.ค. 21:00–02:00"],
      ["ฐาน (เฉลี่ย 4 สัปดาห์)", "฿29,100.00", "ศุกร์ปกติ"],
      ["เทียบฐาน", "+32.0 %", "+฿9,300.00"],
      ["หลังหักค่านักดนตรี", "฿6,300.00", "ค่านักดนตรี ฿3,000.00"],
    ]);
    await expect(toned(page, 2, "up")).toContainText("+฿9,300.00");
    await expect(toned(page, 3, "up")).toHaveText("฿6,300.00");

    await expect(page.getByText("ฐานเทียบ: ศุกร์ปกติ 4 สัปดาห์ล่าสุด (ไม่มีอีเวนต์)")).toBeVisible();
    await expect(page.getByText("ช่วงเวลาเดียวกัน 21:00–02:00")).toBeVisible();
    await expectTexts(weekRows(page), [
      ["ศ. 30 ต.ค.", "฿27,800.00"],
      ["ศ. 6 พ.ย.", "฿30,200.00"],
      ["ศ. 13 พ.ย.", "฿31,400.00"],
      ["ศ. 20 พ.ย. — ข้าม (มีอีเวนต์)", "—"],
      ["ศ. 27 พ.ย.", "฿27,000.00"],
    ]);

    await expect(page.getByText("ยอดช่วงงาน − ฐาน − ค่านักดนตรี")).toBeVisible();
    await expectTexts(sumRows(page), [
      ["ยอดช่วงงาน", "฿38,400.00"],
      ["− ฐานเฉลี่ย", "−฿29,100.00"],
      ["− ค่านักดนตรี", "−฿3,000.00"],
      ["ส่วนเพิ่มสุทธิ", "฿6,300.00"],
    ]);
    await expect(sumRows(page).nth(3)).not.toContainText("+");
    await expect(page.getByRole("alert").filter({ hasText: "ตัวเลข" })).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC2-event-report-ended-1280.png` });
    await page.screenshot({ path: `${PROOF}/AC3-event-report-weeks-1280.png`, fullPage: true });

    await page.getByLabel("ย้อนกลับ", { exact: true }).click();
    await expect(page).toHaveURL(LIST_URL);
  });
});

test.describe("AC 4–7 — baselines, not final, negative", () => {
  test("AC 4: 2 usable weeks", async ({ page }) => {
    await visit(page, reportPath(7));
    await expect(tiles(page).nth(1)).toContainText("ฐาน (เฉลี่ย 2 สัปดาห์)");
    await expect(tiles(page).nth(1)).toContainText("อาทิตย์ปกติ");
    await expect(page.getByText("ฐานเทียบ: อาทิตย์ปกติ 2 สัปดาห์ล่าสุด (ไม่มีอีเวนต์)")).toBeVisible();
    await expect(alert(page, "ใช้ 2 สัปดาห์ที่มี")).toContainText(
      "ร้านมีอาทิตย์ปกติ (ไม่มีอีเวนต์) แค่ 2 สัปดาห์ — ฐานจะแม่นขึ้นเมื่อครบ 4",
    );
    await expectTexts(weekRows(page), [
      [`อา. 4 ต.ค. — ${SKIP_EARLY}`, "—"],
      [`อา. 11 ต.ค. — ${SKIP_EARLY}`, "—"],
      [`อา. 18 ต.ค. — ${SKIP_EARLY}`, "—"],
      [`อา. 25 ต.ค. — ${SKIP_EARLY}`, "—"],
      [`อา. 1 พ.ย. — ${SKIP_EARLY}`, "—"],
      [`อา. 8 พ.ย. — ${SKIP_EARLY}`, "—"],
      ["อา. 15 พ.ย.", "฿21,000.00"],
      ["อา. 22 พ.ย.", "฿20,100.00"],
    ]);
    await page.screenshot({ path: `${PROOF}/AC4-event-report-two-weeks.png`, fullPage: true });
  });

  test("AC 7: revenue below the baseline", async ({ page }) => {
    await visit(page, reportPath(7));
    await expect(tiles(page).nth(1)).toContainText("฿20,550.00");
    await expect(tiles(page).nth(2)).toContainText("−12.4 %");
    await expect(toned(page, 2, "down")).toContainText("−฿2,550.00");
    await expect(toned(page, 3, "down")).toHaveText("−฿2,550.00");
    await expect(tiles(page).nth(3)).toContainText("ค่านักดนตรี ฿0.00");
    await page.screenshot({ path: `${PROOF}/AC7-event-report-negative.png` });
  });

  test("AC 5: no usable week", async ({ page }) => {
    await openJazzWith(page, "noBaseline");
    await expect(tiles(page).nth(0)).toContainText("฿38,400.00");
    await expect(tiles(page).nth(1).getByText("ฐาน", { exact: true })).toBeVisible();
    for (const index of [1, 2, 3]) {
      await expect(tiles(page).nth(index)).toContainText("—");
      await expect(tiles(page).nth(index)).not.toContainText("฿");
    }
    await expect(tiles(page).nth(1)).not.toContainText("ศุกร์ปกติ");
    await expect(alert(page, "ยังไม่มีศุกร์ปกติให้เทียบ")).toContainText(
      "ยังไม่มีศุกร์ปกติให้เทียบ — ตัวเลขเทียบจะขึ้นเมื่อมีวันปกติอย่างน้อย 1 สัปดาห์",
    );
    await expect(page.getByText("ฐานเทียบ: ศุกร์ปกติ (ไม่มีอีเวนต์)")).toBeVisible();
    await expect(weekRows(page)).toHaveCount(8);
    await expectTexts(sumRows(page), [
      ["ยอดช่วงงาน", "฿38,400.00"],
      ["− ค่านักดนตรี", "−฿3,000.00"],
    ]);
    await page.screenshot({ path: `${PROOF}/AC5-event-report-no-baseline.png`, fullPage: true });
  });

  test("AC 6: running event with open bills", async ({ page }) => {
    await visit(page, reportPath(1), LATE);
    await expect(heading(page)).toHaveText(`รายงาน · ${ACOUSTIC} พฤ. 10 ธ.ค.`);
    await expect(alert(page, "ตัวเลขยังไม่สุดท้าย")).toContainText(
      "มีบิลช่วงงานที่ยังไม่ปิด 2 บิล — ตัวเลขอัปเดตเมื่อปิดบิลครบ",
    );
    await expectTexts(tiles(page), [
      ["฿9,200.00", "พฤ. 10 ธ.ค. 21:00–01:00"],
      ["฿8,000.00", "พฤหัสบดีปกติ"],
      ["+15.0 %", "+฿1,200.00"],
      ["−฿1,300.00", "ค่านักดนตรี ฿2,500.00"],
    ]);
    await expect(toned(page, 3, "down")).toHaveText("−฿1,300.00");
    await page.screenshot({ path: `${PROOF}/AC6-event-report-not-final.png` });
  });
});

test.describe("AC 8 — states", () => {
  const unavailable = [
    { n: 5, reason: "อีเวนต์นี้ยังเป็นร่าง", file: "draft" },
    { n: 8, reason: "อีเวนต์นี้ถูกยกเลิก", file: "cancelled" },
    { n: 2, reason: "อีเวนต์ยังไม่เริ่ม", file: "not-started" },
  ];
  for (const { n, reason, file } of unavailable) {
    test(`409 ${file} → reason and back`, async ({ page }) => {
      await visit(page, reportPath(n));
      await expect(page.getByText("ยังดูรายงานอีเวนต์นี้ไม่ได้")).toBeVisible();
      await expect(page.getByText(reason, { exact: true })).toBeVisible();
      await expect(heading(page)).toHaveText("รายงาน");
      await expect(tiles(page)).toHaveCount(0);
      await page.screenshot({ path: `${PROOF}/AC8-event-report-${file}.png` });
      await page.getByText("กลับไปหน้าอีเวนต์", { exact: true }).click();
      await expect(page).toHaveURL(LIST_URL);
    });
  }

  test("404 → ไม่พบอีเวนต์ and back", async ({ page }) => {
    await visit(page, reportPath(9));
    await expect(page.getByText("ไม่พบอีเวนต์", { exact: true })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC8-event-report-not-found.png` });
    await page.getByText("กลับไปหน้าอีเวนต์", { exact: true }).click();
    await expect(page).toHaveURL(LIST_URL);
  });

  test("500 → error, retry shows the report", async ({ page }) => {
    await openJazzWith(page, "error");
    const failed = alert(page, "ลองอีกครั้ง");
    await expect(failed).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC8-event-report-error.png` });
    await control(page, null);
    await failed.getByRole("button", { name: "ลองอีกครั้ง" }).click();
    await expect(tiles(page).nth(0)).toContainText("฿38,400.00");
  });

  test("delayed → skeleton, then the report", async ({ page }) => {
    await openJazzWith(page, "delay");
    await expect(busy(page)).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC8-event-report-skeleton.png` });
    await expect(tiles(page)).toHaveCount(4);
    await expect(busy(page)).toHaveCount(0);
  });
});

test.describe("AC 9 — permission", () => {
  test("staff: denied screen, no tiles, no report request", async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("pos-mock-role", "staff"));
    const calls: string[] = [];
    page.on("request", (request) => {
      if (/\/api\/events\/[^/]+\/report/.test(request.url())) calls.push(request.url());
    });
    await visit(page, reportPath(6));
    await expect(page.getByText("บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้")).toBeVisible();
    await expect(tiles(page)).toHaveCount(0);
    expect(calls).toEqual([]);
    await page.screenshot({ path: `${PROOF}/AC9-event-report-denied.png` });
  });
});

test.describe("AC 10 — layout", () => {
  const fits = (page: Page) => page.locator("main").evaluate((element) => element.scrollWidth <= element.clientWidth);
  const boxes = (page: Page) => Promise.all([0, 1, 2, 3].map(async (index) => (await tiles(page).nth(index).boundingBox())!));
  const box = async (page: Page, name: string) => (await page.getByRole("table", { name }).boundingBox())!;

  test("390: tiles 2 × 2, weeks above the summary, header back works", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1400 });
    await visit(page, reportPath(6));
    await expect(tiles(page)).toHaveCount(4);
    const [first, second, third, fourth] = await boxes(page);
    expect(second.y).toBe(first.y);
    expect(third.y).toBeGreaterThanOrEqual(first.y + first.height);
    expect(fourth.y).toBe(third.y);
    const weeks = await box(page, "สัปดาห์ฐานเทียบ");
    const sum = await box(page, "สรุป");
    expect(sum.y).toBeGreaterThanOrEqual(weeks.y + weeks.height);
    // Full width: both cards span the tile row, less their own padding (the POS rail stays on a phone).
    const rowWidth = second.x + second.width - first.x;
    expect(weeks.width).toBeGreaterThanOrEqual(rowWidth - 40);
    expect(sum.width).toBeGreaterThanOrEqual(rowWidth - 40);
    expect(await fits(page)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC10-event-report-390.png`, fullPage: true });
    await page.getByLabel("ย้อนกลับ", { exact: true }).click();
    await expect(page).toHaveURL(LIST_URL);
  });

  test("1024: one row of 4 tiles", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await visit(page, reportPath(6));
    await expect(tiles(page)).toHaveCount(4);
    const all = await boxes(page);
    expect(all.map((entry) => entry.y)).toEqual(all.map(() => all[0]!.y));
    expect(await fits(page)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC10-event-report-1024.png` });
  });
});
