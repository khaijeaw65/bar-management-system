import { expect, test, type Locator, type Page } from "@playwright/test";

// BRIEF-150 AC 1–15 — the public venue site and the request forms on the MSW mocks (§6 fixtures).
// Clock: พฤ. 10 ธ.ค. 2569 19:56 Bangkok. No login (a fresh context per test).
test.use({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });

type Refusal =
  | "BOT_CHECK_FAILED"
  | "RESERVATION_CONFLICT"
  | "RATE_LIMITED"
  | "RESERVATION_NOT_OPEN"
  | "VALIDATION_ERROR"
  | "INTERNAL_ERROR";

interface PublicControls {
  noEvents?: true;
  noClosedDates?: true;
  venueDown?: true;
  eventsDown?: true;
  requestRefusal?: Refusal;
  refusalTimes?: number;
}

interface TurnstileStubWindow {
  turnstile: {
    render: (el: HTMLElement, opts: { sitekey: string; callback: (token: string) => void }) => string;
    reset: (id?: string) => void;
    remove: (id?: string) => void;
  };
  __turnstileResets?: number;
  __turnstileSitekey?: string;
}

const NOW = new Date("2026-12-10T12:56:00Z");
const PROOF = "../../.field-kit/proof";
const STORAGE = "mock-public-site";
const TEST_SITE_KEY = "1x00000000000000000000AA";

// Venue fixture values this spec asserts (§6 *Mock fixtures*; socials and privacyNotice are the builder's values).
const VENUE = {
  name: "THE LOFT BAR",
  tagline: "บาร์เคาน์เตอร์เล็ก ๆ ในซอยอารีย์ · ดนตรีสดคืนพฤหัสถึงเสาร์",
  aboutStart: "เคาน์เตอร์ 12 ที่ + โต๊ะ 6 ตัว",
  address: "88/12 ซ.อารีย์ 4 พญาไท กรุงเทพฯ",
  phone: "0812340000",
  lineOaUrl: "https://line.me/R/ti/p/@theloftbar",
  instagram: "https://instagram.com/theloftbar",
  facebook: "https://facebook.com/theloftbar.ari",
  gettingHere: "BTS อารีย์ ทางออก 3 เดิน 6 นาที · ลานจอดซอยอารีย์ 4",
  privacyNotice: "ร้านเก็บชื่อและเบอร์โทรเพื่อติดต่อเรื่องการจองเท่านั้น",
};
const CONSENT = "ยินยอมให้ร้านเก็บชื่อและเบอร์โทรเพื่อติดต่อเรื่องการจองนี้ · ลบเบอร์โทรภายใน 30 วันหลังวันจอง";
const EVENTS_HEADING = "คืนนี้ & อีเวนต์ที่จะมาถึง";

interface Seen {
  method: string;
  url: URL;
}

/** Every request the page makes (MSW answers in the service worker, so `page.route` cannot see them — §6). */
function track(page: Page): Seen[] {
  const seen: Seen[] = [];
  page.on("request", (request) => seen.push({ method: request.method(), url: new URL(request.url()) }));
  return seen;
}

const count = (seen: Seen[], method: string, path: RegExp, month?: string) =>
  seen.filter(
    (entry) =>
      entry.method === method &&
      path.test(entry.url.pathname) &&
      (month === undefined || entry.url.searchParams.get("month") === month),
  ).length;

const VENUE_PATH = /\/api\/public\/venue$/;
const EVENTS_PATH = /\/api\/public\/events$/;
const AVAILABILITY_PATH = /\/api\/public\/whole-bar-availability$/;
const REQUEST_PATH = /\/api\/public\/reservation-requests$/;

async function stubTurnstile(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as TurnstileStubWindow;
    let callback: ((token: string) => void) | undefined;
    w.turnstile = {
      render(_el, opts) {
        w.__turnstileSitekey = opts.sitekey;
        callback = opts.callback;
        opts.callback("e2e-token");
        return "w1";
      },
      // A reset clears the guest's tick; the stub ticks again on the next turn, as a guest would.
      reset() {
        w.__turnstileResets = (w.__turnstileResets ?? 0) + 1;
        setTimeout(() => callback?.("e2e-token"), 0);
      },
      remove() {
        callback = undefined;
      },
    };
  });
}

/** Controls set before the first page load (the mock reads them from sessionStorage on every request). */
async function preset(page: Page, controls: PublicControls) {
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key, value), [STORAGE, JSON.stringify(controls)] as const);
}

async function visit(page: Page, path: string, controls?: PublicControls): Promise<Seen[]> {
  await stubTurnstile(page);
  if (controls) await preset(page, controls);
  const seen = track(page);
  await page.clock.setFixedTime(NOW);
  await page.goto(path);
  return seen;
}

const resets = (page: Page) => page.evaluate(() => (window as unknown as TurnstileStubWindow).__turnstileResets ?? 0);
const mainFits = (page: Page) => page.locator("main").evaluate((main) => main.scrollWidth <= main.clientWidth);
const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

async function expectAlert(page: Page, status: "danger" | "warning", title: string, body: string): Promise<Locator> {
  const alert = page.getByRole("alert").filter({ hasText: title });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText(body);
  await expect(alert).toHaveClass(new RegExp(`alert--${status}`));
  return alert;
}

async function typeDate(page: Page, ddmmyyyy: string) {
  await page.getByRole("group", { name: "วัน", exact: true }).getByRole("spinbutton").first().click();
  await page.keyboard.type(ddmmyyyy);
}

async function typeTime(page: Page, label: string, hhmm: string) {
  await page.getByRole("group", { name: label, exact: true }).getByRole("spinbutton").first().click();
  await page.keyboard.type(hhmm);
}

// HeroUI v3 keeps the checkbox input under its drawn box, so a click goes to the label (purchasing-reorder.spec.ts:70).
const tickConsent = (page: Page) =>
  page.locator("label").filter({ has: page.getByRole("checkbox", { name: CONSENT }) }).click();

async function fillTableForm(page: Page) {
  await page.getByLabel("ชื่อ", { exact: true }).fill("คุณบี");
  await page.getByLabel("เบอร์โทร", { exact: true }).fill("0812344421");
  await page.getByLabel("จำนวนคน", { exact: true }).fill("6");
  await typeDate(page, "12122026");
  await typeTime(page, "เวลา", "2030");
  await page.getByLabel("หมายเหตุ", { exact: true }).fill("ขอนั่งใกล้เวที");
  await tickConsent(page);
  await expect(page.getByLabel(CONSENT)).toBeChecked();
}

async function expectTableFieldsKept(page: Page) {
  await expect(page.getByLabel("ชื่อ", { exact: true })).toHaveValue("คุณบี");
  await expect(page.getByLabel("เบอร์โทร", { exact: true })).toHaveValue("0812344421");
  await expect(page.getByLabel("หมายเหตุ", { exact: true })).toHaveValue("ขอนั่งใกล้เวที");
  await expect(page.getByLabel(CONSENT)).toBeChecked();
}

const send = (page: Page) => page.getByRole("button", { name: "ส่งคำขอ", exact: true }).click();
const day = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test.describe("AC 1–5 — the home", () => {
  test("AC 1 — hero, no POS shell, one venue and one events read", async ({ page }) => {
    const seen = await visit(page, "/events");
    await expect(page.getByRole("heading", { level: 1, name: VENUE.name, exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/events$/);
    await expect(page.getByRole("navigation", { name: "เมนูหลัก" })).toHaveCount(0);
    await expect(page.getByText(VENUE.tagline, { exact: true })).toBeVisible();
    await expect(page.getByRole("img", { name: "รูปปก", exact: true })).toBeVisible();
    await expect(page.getByText("เปิดอยู่ · ปิด 02:00", { exact: true })).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: "จองโต๊ะ", exact: true })).toHaveAttribute("href", "/events/book/table");
    await expect(region(page, EVENTS_HEADING).getByRole("article")).toHaveCount(3);
    expect(count(seen, "GET", VENUE_PATH)).toBe(1);
    expect(count(seen, "GET", EVENTS_PATH)).toBe(1);
    await page.screenshot({ path: `${PROOF}/AC1-public-home.png`, fullPage: true });

    await page.getByRole("link", { name: "ดูอีเวนต์", exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect(page.getByRole("heading", { name: EVENTS_HEADING, exact: true })).toBeInViewport();
  });

  test("AC 2 — event cards in start order, poster or fallback, ticket price and buy link", async ({ page }) => {
    await visit(page, "/events");
    const events = region(page, EVENTS_HEADING);
    await expect(events.getByRole("heading", { level: 3 })).toHaveText(["Acoustic Thursday", "Vinyl Night vol.3", "ดูบอลคืนดึก"]);

    const acoustic = events.getByRole("article", { name: "Acoustic Thursday", exact: true });
    const vinyl = events.getByRole("article", { name: "Vinyl Night vol.3", exact: true });
    const football = events.getByRole("article", { name: "ดูบอลคืนดึก", exact: true });
    await expect(acoustic).toContainText("พฤ. 10 ธ.ค. · 21:00");
    await expect(acoustic).toContainText("ดนตรีสด");
    await expect(vinyl).toContainText("ส. 12 ธ.ค. · 20:00");
    await expect(vinyl).toContainText("DJ");
    await expect(football).toContainText("พ. 16 ธ.ค. · 02:45");
    await expect(football).toContainText("ดูบอล");

    const poster = vinyl.getByRole("img", { name: "Vinyl Night vol.3", exact: true });
    await expect(poster).toBeVisible();
    const box = await poster.boundingBox();
    expect(box).not.toBeNull();
    if (box) expect(box.width / box.height).toBeCloseTo(0.8, 1);
    await expect(acoustic.getByRole("img", { name: "Acoustic Thursday", exact: true })).toBeVisible();
    await expect(football.getByRole("img")).toHaveCount(0);
    await expect(football.getByText("ดูบอลคืนดึก", { exact: true })).toHaveCount(2);

    await expect(vinyl).toContainText("฿300 · เหลือ 8 ใบ");
    await expect(vinyl.getByRole("link", { name: "ซื้อตั๋ว", exact: true })).toHaveAttribute(
      "href",
      /^\/events\/[0-9a-f-]{36}\/tickets$/,
    );
    for (const open of [acoustic, football]) {
      await expect(open.getByRole("link", { name: "ซื้อตั๋ว", exact: true })).toHaveCount(0);
      await expect(open).not.toContainText("฿");
    }
  });

  test("AC 3 — no events", async ({ page }) => {
    await visit(page, "/events", { noEvents: true });
    const events = region(page, EVENTS_HEADING);
    await expect(events).toContainText("ยังไม่มีอีเวนต์ที่ประกาศ — ติดตามได้ทาง LINE");
    await expect(events.locator(`a[href="${VENUE.lineOaUrl}"]`)).toBeVisible();
    await expect(events.getByRole("article")).toHaveCount(0);
  });

  test("AC 4 — the private banner above the hero, and none without closed dates", async ({ page }) => {
    await visit(page, "/events");
    const title = page.getByText("ส. 19 ธ.ค. ปิดรับลูกค้าทั่วไป (งานเหมาร้าน)", { exact: true });
    await expect(title).toBeVisible();
    await expect(page.getByText("ร้านถูกจองเหมาทั้งร้านคืนนั้น · วันอื่นจองโต๊ะได้ตามปกติ", { exact: true })).toBeVisible();
    const bannerBox = await title.boundingBox();
    const heroBox = await page.getByRole("heading", { level: 1, name: VENUE.name, exact: true }).boundingBox();
    expect(bannerBox && heroBox && bannerBox.y < heroBox.y).toBe(true);
    await expect(page.getByText(/16 ม\.ค\.|23 ม\.ค\./)).toHaveCount(0);
  });

  test("AC 4 — no banner when no date is closed", async ({ page }) => {
    await visit(page, "/events", { noClosedDates: true });
    await expect(page.getByRole("heading", { level: 1, name: VENUE.name, exact: true })).toBeVisible();
    await expect(region(page, EVENTS_HEADING).getByRole("article")).toHaveCount(3);
    await expect(page.getByText(/ปิดรับลูกค้าทั่วไป/)).toHaveCount(0);
  });

  test("AC 5 — about, booking, contact, hours and footer", async ({ page }) => {
    await visit(page, "/events");
    const about = region(page, "เกี่ยวกับร้าน");
    await expect(about).toContainText(VENUE.aboutStart);
    await expect(about.getByRole("img", { name: /^รูปบรรยากาศร้าน [1-8]$/ })).toHaveCount(8);
    await expect(about.getByRole("img", { name: "รูปบรรยากาศร้าน 8", exact: true })).toBeAttached();

    await expect(page.getByRole("heading", { name: "ขอจองโต๊ะ", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "ขอเหมาร้าน", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "ขอจองโต๊ะ", exact: true })).toHaveAttribute("href", "/events/book/table");
    await expect(page.getByRole("link", { name: "ดูวันว่าง", exact: true })).toHaveAttribute("href", "/events/book/whole-bar");

    const contact = region(page, "ติดต่อ & เดินทาง");
    await expect(contact).toContainText(VENUE.address);
    await expect(contact).toContainText(VENUE.gettingHere);
    const map = contact.getByRole("link", { name: "เปิดแผนที่", exact: true });
    await expect(map).toHaveAttribute("href", /^https:\/\//);
    await expect(map).toHaveAttribute("target", "_blank");
    await expect(contact.getByRole("link", { name: `โทร ${VENUE.phone}`, exact: true })).toHaveAttribute(
      "href",
      `tel:${VENUE.phone}`,
    );
    await expect(contact.locator(`a[href="${VENUE.lineOaUrl}"]`)).toBeVisible();
    await expect(contact.locator(`a[href="${VENUE.instagram}"]`)).toBeVisible();
    await expect(contact.locator(`a[href="${VENUE.facebook}"]`)).toBeVisible();

    const rows = region(page, "เวลาเปิด").getByRole("listitem");
    await expect(rows).toHaveCount(7);
    const expected: [string, string][] = [
      ["อา", "18:00 – 02:00"],
      ["จ", "ปิด"],
      ["อ", "18:00 – 01:00"],
      ["พ", "18:00 – 01:00"],
      ["พฤ", "18:00 – 02:00"],
      ["ศ", "18:00 – 02:00"],
      ["ส", "18:00 – 02:00"],
    ];
    for (const [index, [label, time]] of expected.entries()) {
      await expect(rows.nth(index)).toContainText(label);
      await expect(rows.nth(index)).toContainText(time);
    }
    const weight = (row: Locator) => row.evaluate((el) => Number(getComputedStyle(el).fontWeight));
    expect(await weight(rows.nth(4))).toBeGreaterThanOrEqual(600);
    expect(await weight(rows.nth(0))).toBeLessThan(600);

    const footer = page.getByRole("contentinfo");
    await expect(footer).toContainText("20+");
    await expect(footer).toContainText("สำหรับผู้มีอายุ 20 ปีขึ้นไป");
    await expect(footer).toContainText(`© ${VENUE.name} · ${VENUE.address}`);
    await footer.getByRole("button", { name: "นโยบายความเป็นส่วนตัว", exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText(VENUE.privacyNotice);
  });
});

test.describe("AC 6 — load errors", () => {
  test("venue down → the shared load error at once, retry after it clears → the home", async ({ page }) => {
    const seen = await visit(page, "/events", { venueDown: true });
    const error = page.getByRole("alert").filter({ has: page.getByRole("button", { name: "ลองอีกครั้ง", exact: true }) });
    await expect(error).toBeVisible({ timeout: 4_000 });
    await expect(page.getByRole("heading", { level: 1, name: VENUE.name, exact: true })).toHaveCount(0);
    expect(count(seen, "GET", VENUE_PATH)).toBe(1);

    await page.evaluate((key) => sessionStorage.setItem(key, "{}"), STORAGE);
    await error.getByRole("button", { name: "ลองอีกครั้ง", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: VENUE.name, exact: true })).toBeVisible();
  });

  test("events down → only the events section shows the load error", async ({ page }) => {
    await visit(page, "/events", { eventsDown: true });
    const events = region(page, EVENTS_HEADING);
    await expect(events.getByRole("alert")).toBeVisible({ timeout: 4_000 });
    await expect(events.getByRole("button", { name: "ลองอีกครั้ง", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: VENUE.name, exact: true })).toBeVisible();
    await expect(region(page, "เกี่ยวกับร้าน")).toBeVisible();
    await expect(region(page, "เวลาเปิด")).toBeVisible();
  });
});

test.describe("AC 7–10 — table request", () => {
  test("AC 7 — the form", async ({ page }) => {
    await visit(page, "/events/book/table");
    await expect(page.getByRole("heading", { level: 1, name: "ขอจองโต๊ะ", exact: true })).toBeVisible();
    await expect(page.getByText("จองได้ทุกวันที่ร้านเปิด · ร้านยืนยันและจัดโต๊ะให้ทางโทรศัพท์ / LINE", { exact: true })).toBeVisible();
    for (const label of ["ชื่อ", "เบอร์โทร", "จำนวนคน", "หมายเหตุ"]) {
      await expect(page.getByLabel(label, { exact: true })).toBeVisible();
    }
    await expect(page.getByRole("group", { name: "วัน", exact: true })).toBeVisible();
    await expect(page.getByRole("group", { name: "เวลา", exact: true })).toBeVisible();
    await expect(page.getByLabel(CONSENT)).not.toBeChecked();
    await expect(page.getByRole("button", { name: "นโยบายความเป็นส่วนตัว", exact: true })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as TurnstileStubWindow).__turnstileSitekey))
      .toBe(TEST_SITE_KEY);
    await expect(page.getByText("ยังไม่ต้องจ่ายเงิน — ร้านส่ง QR มัดจำทางแชทถ้าต้องใช้", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "ส่งคำขอ", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "กลับหน้าร้าน", exact: true })).toHaveAttribute("href", "/events");
  });

  test("AC 8 — client checks before any request", async ({ page }) => {
    const seen = await visit(page, "/events/book/table");
    await page.getByLabel("เบอร์โทร", { exact: true }).fill("08x-123");
    await send(page);

    await expectAlert(page, "danger", "ยังส่งไม่ได้ — แก้ 3 จุด", "ใส่ชื่อ เบอร์โทร 10 หลัก และติ๊กยินยอม");
    await expect(page.getByText("ใส่ชื่อ", { exact: true })).toBeVisible();
    await expect(page.getByText("เบอร์โทร 10 หลัก", { exact: true })).toBeVisible();
    await expect(page.getByLabel("ชื่อ", { exact: true })).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("เบอร์โทร", { exact: true })).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel(CONSENT)).toHaveAttribute("aria-invalid", "true");
    expect(count(seen, "POST", REQUEST_PATH)).toBe(0);
    expect(new URL(page.url()).search).toBe("");
    await page.screenshot({ path: `${PROOF}/AC8-table-form-invalid.png`, fullPage: true });
  });

  test("AC 9 — a valid request is sent once and shows the sent state", async ({ page }) => {
    await visit(page, "/events/book/table");
    await fillTableForm(page);
    const posted = page.waitForRequest((request) => request.method() === "POST" && REQUEST_PATH.test(new URL(request.url()).pathname));
    await send(page);
    await expect(page.getByRole("button", { name: "กำลังส่ง…", exact: true })).toBeDisabled();
    expect((await posted).postDataJSON()).toEqual({
      scope: "seats",
      startsAt: "2026-12-12T20:30:00+07:00",
      guestName: "คุณบี",
      guestPhone: "0812344421",
      headcount: 6,
      note: "ขอนั่งใกล้เวที",
      consent: true,
      turnstileToken: "e2e-token",
    });

    await expect(page.getByText("ส่งคำขอแล้ว — รอยืนยัน", { exact: true })).toBeVisible();
    await expect(
      page.getByText(
        "ร้านจะยืนยันและแจ้งโต๊ะทางโทรศัพท์ / LINE · ถ้าต้องมัดจำ ร้านส่ง QR ให้ทางแชท (หน้าเว็บไม่รับชำระเงิน)",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(page.getByText("ส. 12 ธ.ค. · 20:30 · 6 คน · คุณบี", { exact: true })).toBeVisible();
    await expect(page.locator("main")).not.toContainText("0812344421");
    await expect(page.getByRole("link", { name: "กลับหน้าร้าน", exact: true })).toHaveAttribute("href", "/events");
    expect(new URL(page.url()).search).toBe("");
    expect(await page.evaluate(() => Object.keys(sessionStorage).filter((key) => key !== "mock-public-site"))).toEqual([]);
    expect(await page.evaluate(() => JSON.stringify(Object.values(localStorage)))).not.toContain("0812344421");
    await page.screenshot({ path: `${PROOF}/AC9-table-form-sent.png`, fullPage: true });
  });

  test("AC 10 — BOT_CHECK_FAILED twice resets the widget and offers LINE the second time", async ({ page }) => {
    const seen = await visit(page, "/events/book/table", { requestRefusal: "BOT_CHECK_FAILED", refusalTimes: 2 });
    await fillTableForm(page);
    await send(page);
    const first = await expectAlert(page, "danger", "ยืนยันว่าไม่ใช่บอทไม่สำเร็จ", "ติ๊กยืนยันอีกครั้งแล้วกดส่ง");
    await expect(first).not.toContainText("หรือทักทาง LINE");
    await expect.poll(() => resets(page)).toBe(1);
    await expectTableFieldsKept(page);

    await send(page);
    await expect.poll(() => count(seen, "POST", REQUEST_PATH)).toBe(2);
    const second = await expectAlert(page, "danger", "ยืนยันว่าไม่ใช่บอทไม่สำเร็จ", "ติ๊กยืนยันอีกครั้งแล้วกดส่ง หรือทักทาง LINE");
    await expect(second.locator(`a[href="${VENUE.lineOaUrl}"]`)).toBeVisible();
    await expect.poll(() => resets(page)).toBe(2);
    await expectTableFieldsKept(page);
    await page.screenshot({ path: `${PROOF}/AC10-table-form-bot-twice.png`, fullPage: true });
  });

  const refusals: { refusal: Refusal; status: "danger" | "warning"; title: string; body: string; dateError?: string }[] = [
    {
      refusal: "RESERVATION_CONFLICT",
      status: "warning",
      title: "วันที่เลือกร้านปิดรับลูกค้าทั่วไป",
      body: "ส. 12 ธ.ค. มีงานเหมาร้าน — เลือกวันอื่น",
      dateError: "วันที่เลือกปิดรับลูกค้าทั่วไป",
    },
    { refusal: "RATE_LIMITED", status: "warning", title: "ส่งคำขอบ่อยเกินไป", body: "ลองใหม่ได้อีกครั้งใน 1 นาที หรือทักทาง LINE" },
    {
      refusal: "RESERVATION_NOT_OPEN",
      status: "warning",
      title: "ยังไม่เปิดรับจองวันนั้น",
      body: "รับจองล่วงหน้าได้ถึงสิ้นเดือน มิ.ย. 2570 — เลือกวันอื่น",
      dateError: "เกินช่วงที่เปิดรับจอง",
    },
    { refusal: "VALIDATION_ERROR", status: "danger", title: "เวลาจองต้องเป็นเวลาในอนาคต", body: "เวลาจองต้องเป็นเวลาในอนาคต" },
    { refusal: "INTERNAL_ERROR", status: "danger", title: "ส่งไม่สำเร็จ — ลองอีกครั้ง", body: "ส่งไม่สำเร็จ — ลองอีกครั้ง" },
  ];

  for (const { refusal, status, title, body, dateError } of refusals) {
    test(`AC 10 — ${refusal} keeps the fields and resets the widget`, async ({ page }) => {
      const seen = await visit(page, "/events/book/table", { requestRefusal: refusal });
      await fillTableForm(page);
      await send(page);
      await expectAlert(page, status, title, body);
      if (dateError) await expect(page.getByText(dateError, { exact: true })).toBeVisible();
      await expect.poll(() => resets(page)).toBe(1);
      expect(count(seen, "POST", REQUEST_PATH)).toBe(1);
      await expectTableFieldsKept(page);
      await expect(page.getByRole("button", { name: "ส่งคำขอ", exact: true })).toBeEnabled();
    });
  }
});

test.describe("AC 11–13 — whole-bar request", () => {
  test("AC 11 — the form and this month's calendar", async ({ page }) => {
    const seen = await visit(page, "/events/book/whole-bar");
    await expect(page.getByRole("heading", { level: 1, name: "ขอจองเหมาทั้งร้าน", exact: true })).toBeVisible();
    await expect(page.getByText("เลือกวันที่ยังว่าง · เจ้าของจะติดต่อกลับเพื่อคุยค่าเหมาร้านและมัดจำ", { exact: true })).toBeVisible();
    await expect(page.getByText("ธ.ค. 2569", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "เดือนก่อน", exact: true })).toBeDisabled();
    await expect(day(page, "9 ธ.ค. 2569")).toBeDisabled();
    await expect(day(page, "10 ธ.ค. 2569")).toBeEnabled();
    await expect(day(page, "19 ธ.ค. 2569")).toBeDisabled();
    await expect(day(page, "19 ธ.ค. 2569")).toContainText("Private");
    await expect(
      page.getByText("เลือกได้ถึง มิ.ย. 2570 (ล่วงหน้า 6 เดือน) · วันที่ขีดฆ่า = มีงานเหมาร้านแล้ว", { exact: true }),
    ).toBeVisible();
    await expect.poll(() => count(seen, "GET", AVAILABILITY_PATH, "2026-12")).toBe(1);

    for (const label of ["ชื่อ", "เบอร์โทร", "จำนวนคน", "โอกาส / รายละเอียด"]) {
      await expect(page.getByLabel(label, { exact: true })).toBeVisible();
    }
    await expect(page.getByRole("group", { name: "เวลาเริ่ม", exact: true })).toBeVisible();
    await expect(page.getByRole("group", { name: "เวลาเลิก", exact: true })).toBeVisible();
    await expect(page.getByLabel(CONSENT)).not.toBeChecked();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as TurnstileStubWindow).__turnstileSitekey))
      .toBe(TEST_SITE_KEY);
    await page.screenshot({ path: `${PROOF}/AC11-whole-bar-form.png`, fullPage: true });
  });

  test("AC 12 — months to the horizon, each read once", async ({ page }) => {
    const seen = await visit(page, "/events/book/whole-bar");
    await expect(page.getByText("ธ.ค. 2569", { exact: true })).toBeVisible();
    const months: [string, string][] = [
      ["ม.ค. 2570", "2027-01"],
      ["ก.พ. 2570", "2027-02"],
      ["มี.ค. 2570", "2027-03"],
      ["เม.ย. 2570", "2027-04"],
      ["พ.ค. 2570", "2027-05"],
      ["มิ.ย. 2570", "2027-06"],
    ];
    for (const [label, month] of months) {
      await page.getByRole("button", { name: "เดือนถัดไป", exact: true }).click();
      await expect(page.getByText(label, { exact: true })).toBeVisible();
      await expect.poll(() => count(seen, "GET", AVAILABILITY_PATH, month)).toBe(1);
      if (month === "2027-01") {
        for (const taken of ["16 ม.ค. 2570", "23 ม.ค. 2570"]) {
          await expect(day(page, taken)).toBeDisabled();
          await expect(day(page, taken)).toContainText("Private");
        }
        await expect(day(page, "9 ม.ค. 2570")).toBeEnabled();
      }
    }
    await expect(page.getByRole("button", { name: "เดือนถัดไป", exact: true })).toBeDisabled();
    await expect(day(page, "30 มิ.ย. 2570")).toBeEnabled();
    await expect(day(page, "1 มิ.ย. 2570")).toBeEnabled();
    await expect(page.getByText("เดือนสุดท้ายที่รับจอง (ล่วงหน้า 6 เดือน)", { exact: true })).toBeVisible();

    for (let back = 0; back < 6; back += 1) await page.getByRole("button", { name: "เดือนก่อน", exact: true }).click();
    await expect(page.getByText("ธ.ค. 2569", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "เดือนก่อน", exact: true })).toBeDisabled();
    for (const month of ["2026-12", ...months.map(([, key]) => key)]) {
      expect(count(seen, "GET", AVAILABILITY_PATH, month)).toBe(1);
    }
  });

  test("AC 13 — a whole-bar request ends the next day and shows the sent state", async ({ page }) => {
    await visit(page, "/events/book/whole-bar");
    await day(page, "26 ธ.ค. 2569").click();
    await typeTime(page, "เวลาเริ่ม", "1900");
    await typeTime(page, "เวลาเลิก", "0200");
    await page.getByLabel("ชื่อ", { exact: true }).fill("คุณเอช");
    await page.getByLabel("เบอร์โทร", { exact: true }).fill("0812344421");
    await page.getByLabel("จำนวนคน", { exact: true }).fill("25");
    await page.getByLabel("โอกาส / รายละเอียด", { exact: true }).fill("งานเลี้ยงบริษัท ขอไมค์");
    await tickConsent(page);

    const posted = page.waitForRequest((request) => request.method() === "POST" && REQUEST_PATH.test(new URL(request.url()).pathname));
    await send(page);
    expect((await posted).postDataJSON()).toEqual({
      scope: "whole_bar",
      startsAt: "2026-12-26T19:00:00+07:00",
      endsAt: "2026-12-27T02:00:00+07:00",
      guestName: "คุณเอช",
      guestPhone: "0812344421",
      headcount: 25,
      note: "งานเลี้ยงบริษัท ขอไมค์",
      consent: true,
      turnstileToken: "e2e-token",
    });
    await expect(page.getByText("ส่งคำขอแล้ว — รอเจ้าของติดต่อกลับ", { exact: true })).toBeVisible();
    await expect(
      page.getByText("คำขอนี้ยังไม่ล็อกวัน · เจ้าของจะโทรคุยค่าเหมาร้านและมัดจำภายใน 1 วัน", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("ส. 26 ธ.ค. · 19:00–02:00 · 25 คน · คุณเอช", { exact: true })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC13-whole-bar-sent.png`, fullPage: true });
  });
});

test.describe("AC 14–15 — sizes", () => {
  test("AC 14 — 390: swipe rows, one-column forms, the calendar fits", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await visit(page, "/events");
    await expect(page.getByText("ปัดดูอีเวนต์ถัดไป · 1 / 3", { exact: true })).toBeVisible();
    const scrolls = (list: Locator) => list.evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(await scrolls(region(page, EVENTS_HEADING).getByRole("list"))).toBe(true);
    await expect(page.getByText("ปัดดูรูป · 1 / 8", { exact: true })).toBeVisible();
    expect(await scrolls(region(page, "เกี่ยวกับร้าน").getByRole("list"))).toBe(true);
    expect(await mainFits(page)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC14-public-home-390.png`, fullPage: true });

    await page.goto("/events/book/table");
    const name = await page.getByLabel("ชื่อ", { exact: true }).boundingBox();
    const phone = await page.getByLabel("เบอร์โทร", { exact: true }).boundingBox();
    expect(name && phone && Math.abs(name.x - phone.x) < 1 && phone.y > name.y).toBe(true);
    expect(await mainFits(page)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC14-table-form-390.png`, fullPage: true });

    await page.goto("/events/book/whole-bar");
    const saturday = await day(page, "26 ธ.ค. 2569").boundingBox();
    expect(saturday && saturday.x + saturday.width <= 390).toBe(true);
    expect(await mainFits(page)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC14-whole-bar-390.png`, fullPage: true });
  });

  test("AC 15 — 1024: the home and the whole-bar form fit", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await visit(page, "/events");
    await expect(region(page, EVENTS_HEADING).getByRole("article")).toHaveCount(3);
    expect(await mainFits(page)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC15-public-home-1024.png`, fullPage: true });

    await page.goto("/events/book/whole-bar");
    await expect(day(page, "26 ธ.ค. 2569")).toBeVisible();
    expect(await mainFits(page)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC15-whole-bar-1024.png`, fullPage: true });
  });
});
