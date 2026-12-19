import { expect, test, type Locator, type Page } from "@playwright/test";

// BRIEF-152 AC 1–8 (DEFECT-030) — the public header and the contact + hours row on the MSW mocks
// (BRIEF-150 §6 fixtures). Clock: พฤ. 10 ธ.ค. 2569 19:56 Bangkok. No login (a fresh context per test).
test.use({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });

interface PublicControls {
  venueDown?: true;
  noHours?: true;
  noHoursNull?: true;
  mixedCaseName?: true;
}

const NOW = new Date("2026-12-10T12:56:00Z");
const PROOF = "../../.field-kit/proof";
const STORAGE = "mock-public-site";

const VENUE = {
  name: "THE LOFT BAR",
  mixedName: "The Loft Bar",
  address: "88/12 ซ.อารีย์ 4 พญาไท กรุงเทพฯ",
  gettingHere: "BTS อารีย์ ทางออก 3 เดิน 6 นาที · ลานจอดซอยอารีย์ 4",
  phone: "0812340000",
  lineOaUrl: "https://line.me/R/ti/p/@theloftbar",
  instagram: "https://instagram.com/theloftbar",
  facebook: "https://facebook.com/theloftbar.ari",
};

const NAV_ITEMS = ["อีเวนต์", "เกี่ยวกับร้าน", "จองโต๊ะ", "เหมาร้าน", "ติดต่อ"];
const HOME_HREFS = ["#events", "#about", "/events/book/table", "/events/book/whole-bar", "#contact"];
const FORM_HREFS = ["/events#events", "/events#about", "/events/book/table", "/events/book/whole-bar", "/events#contact"];
const CONTACT_HEADING = "ติดต่อ & เดินทาง";
const ABOUT_HEADING = "เกี่ยวกับร้าน";
const NO_HOURS = "ยังไม่ได้ตั้งเวลาเปิด";

async function stubTurnstile(page: Page) {
  await page.addInitScript(() => {
    Object.assign(window, {
      turnstile: {
        render(_el: HTMLElement, opts: { callback: (token: string) => void }) {
          opts.callback("e2e-token");
          return "w1";
        },
        reset() {},
        remove() {},
      },
    });
  });
}

/** Controls set before the first page load (the mock reads them from sessionStorage on every request). */
async function preset(page: Page, controls: PublicControls) {
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key, value), [STORAGE, JSON.stringify(controls)] as const);
}

async function visit(page: Page, path: string, controls?: PublicControls) {
  await stubTurnstile(page);
  if (controls) await preset(page, controls);
  await page.clock.setFixedTime(NOW);
  await page.goto(path);
}

const banner = (page: Page) => page.getByRole("banner");
const nav = (page: Page) => banner(page).getByRole("navigation", { name: "เมนูหน้าร้าน", exact: true });
const menuButton = (page: Page) => banner(page).getByRole("button", { name: "เปิดเมนู", exact: true });
const sheet = (page: Page) => page.getByRole("dialog", { name: "เมนู", exact: true });
const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const mainFits = (page: Page) => page.locator("main").evaluate((main) => main.scrollWidth <= main.clientWidth);
const colorOf = (el: Locator) => el.evaluate((node) => getComputedStyle(node).color);
const weightOf = (el: Locator) => el.evaluate((node) => Number(getComputedStyle(node).fontWeight));

/** The contact card: the innermost block holding both the address and the map button (it has no accessible name). */
const contactCard = (page: Page) =>
  region(page, CONTACT_HEADING)
    .locator("div")
    .filter({ has: page.getByRole("link", { name: "เปิดแผนที่", exact: true }) })
    .filter({ hasText: VENUE.address })
    .last();

/** The home's late blocks (events, the private-night banner) are in, so boxes no longer move. */
async function settled(page: Page) {
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByText(/ปิดรับลูกค้าทั่วไป/)).toBeVisible();
}

async function boxOf(el: Locator) {
  const box = await el.boundingBox();
  if (box === null) throw new Error("element has no box");
  return box;
}

/** `name`'s heading is on screen and below the sticky header. */
async function expectBelowHeader(page: Page, name: string) {
  await expect(heading(page, name)).toBeInViewport();
  await expect
    .poll(async () => {
      const bar = await boxOf(banner(page));
      return (await boxOf(heading(page, name))).y - (bar.y + bar.height);
    })
    .toBeGreaterThanOrEqual(0);
}

async function expectLinks(links: Locator, hrefs: string[], current: string) {
  await expect(links).toHaveText(NAV_ITEMS);
  for (const [index, label] of NAV_ITEMS.entries()) {
    await expect(links.nth(index)).toHaveAttribute("href", hrefs[index] ?? "");
    if (label === current) await expect(links.nth(index)).toHaveAttribute("aria-current", "page");
    else await expect(links.nth(index)).not.toHaveAttribute("aria-current");
  }
}

test.describe("DEFECT-030 / AC 1–3 — the header at 1280", () => {
  test("repro, AC 1 — banner with the venue name and the nav on the home, staying at the top", async ({ page }) => {
    await visit(page, "/events");
    await expect(banner(page)).toBeVisible();

    const home = banner(page).getByRole("link", { name: VENUE.name, exact: true });
    await expect(home).toHaveAttribute("href", "/events");
    await expect(home).toHaveText(VENUE.name);
    await expect(home).toHaveCSS("text-transform", "uppercase");
    await expect(banner(page).getByRole("heading")).toHaveCount(0);

    const links = nav(page).getByRole("link");
    await expectLinks(links, HOME_HREFS, "อีเวนต์");
    expect(await colorOf(links.nth(0))).toBe(await colorOf(home));
    expect(await colorOf(links.nth(2))).not.toBe(await colorOf(home));
    await expect(menuButton(page)).toHaveCount(0);
    await settled(page);

    const bar = await boxOf(banner(page));
    expect(bar.y + bar.height).toBeLessThanOrEqual((await boxOf(page.locator("main"))).y);
    await page.screenshot({ path: `${PROOF}/AC1-header-home-1280.png` });

    await page.mouse.wheel(0, 3000);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
    await expect.poll(async () => (await boxOf(banner(page))).y).toBe(0);
  });

  test("AC 1 — the venue down: the bar keeps the nav, without a name or an error of its own", async ({ page }) => {
    await visit(page, "/events", { venueDown: true });
    await expect(page.getByRole("button", { name: "ลองอีกครั้ง", exact: true })).toBeVisible();
    await expect(nav(page)).toBeVisible();
    await expect(banner(page).getByRole("link", { name: VENUE.name, exact: true })).toHaveCount(0);
    await expect(banner(page).getByRole("alert")).toHaveCount(0);
  });

  for (const { item, target, hash } of [
    { item: "ติดต่อ", target: CONTACT_HEADING, hash: "contact" },
    { item: "เกี่ยวกับร้าน", target: ABOUT_HEADING, hash: "about" },
  ]) {
    test(`AC 2 — ${item} scrolls its heading into view below the header`, async ({ page }) => {
      await visit(page, "/events");
      await settled(page);
      await expect(nav(page)).toBeVisible();
      await expect(heading(page, target)).not.toBeInViewport();
      await nav(page).getByRole("link", { name: item, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/events#${hash}$`));
      await expectBelowHeader(page, target);
      await page.screenshot({ path: `${PROOF}/AC2-header-scrolled-${hash}.png` });
    });
  }

  for (const { path, current, slug } of [
    { path: "/events/book/table", current: "จองโต๊ะ", slug: "table" },
    { path: "/events/book/whole-bar", current: "เหมาร้าน", slug: "whole-bar" },
  ]) {
    test(`AC 3 — the same header on ${path}`, async ({ page }) => {
      await visit(page, path);
      await expect(page.getByRole("link", { name: "กลับหน้าร้าน", exact: true })).toBeVisible();
      await expect(banner(page).getByRole("link", { name: VENUE.name, exact: true })).toHaveAttribute("href", "/events");
      await expectLinks(nav(page).getByRole("link"), FORM_HREFS, current);
      await page.screenshot({ path: `${PROOF}/AC3-header-${slug}-1280.png` });
    });
  }

  test("AC 3 — ติดต่อ from the table form lands on the home's contact section", async ({ page }) => {
    await visit(page, "/events/book/table");
    await expect(nav(page)).toBeVisible();
    await nav(page).getByRole("link", { name: "ติดต่อ", exact: true }).click();
    await expect(page).toHaveURL(/\/events#contact$/);
    await expectBelowHeader(page, CONTACT_HEADING);
    await page.screenshot({ path: `${PROOF}/AC3-header-contact-from-form.png` });
  });
});

test.describe("AC 4 — the menu at 390", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("AC 4 — a menu button opens a sheet with the five links; ติดต่อ closes it and scrolls", async ({ page }) => {
    await visit(page, "/events");
    await expect(menuButton(page)).toBeVisible();
    await expect(nav(page)).toHaveCount(0);
    await expect(banner(page).getByRole("link", { name: "ติดต่อ", exact: true })).toHaveCount(0);
    await expect(sheet(page)).toHaveCount(0);
    await settled(page);

    await menuButton(page).click();
    await expect(sheet(page)).toBeVisible();
    await expectLinks(sheet(page).getByRole("link"), HOME_HREFS, "อีเวนต์");
    await page.screenshot({ path: `${PROOF}/AC4-header-menu-390.png` });

    await sheet(page).getByRole("link", { name: "ติดต่อ", exact: true }).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/events#contact$/);
    await expectBelowHeader(page, CONTACT_HEADING);
    expect(await mainFits(page)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC4-header-contact-390.png` });
  });

  test("AC 4 — the form page's menu marks จองโต๊ะ", async ({ page }) => {
    await visit(page, "/events/book/table");
    await expect(menuButton(page)).toBeVisible();
    await menuButton(page).click();
    await expectLinks(sheet(page).getByRole("link"), FORM_HREFS, "จองโต๊ะ");
    expect(await mainFits(page)).toBe(true);
  });
});

test.describe("AC 5–6 — contact and opening hours", () => {
  for (const width of [1280, 1024]) {
    test(`AC 5 — one row of two cards at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await visit(page, "/events");
      await settled(page);
      const contact = region(page, CONTACT_HEADING);
      await expect(heading(page, CONTACT_HEADING)).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 2, name: "เวลาเปิด", exact: true })).toHaveCount(0);

      const card = contactCard(page);
      const rows = card.getByRole("listitem");
      await expect(rows).toHaveCount(4);
      await expect(rows.nth(0)).toContainText(VENUE.address);
      await expect(rows.nth(0)).toContainText(VENUE.gettingHere);
      await expect(rows.nth(1)).toHaveText(VENUE.phone);
      await expect(rows.nth(2)).toContainText("LINE");
      await expect(rows.nth(2)).toContainText("จองโต๊ะ / ถามอีเวนต์");
      await expect(rows.nth(3).getByRole("link")).toHaveText(["Instagram", "Facebook"]);
      for (const index of [0, 1, 2]) await expect(rows.nth(index).getByRole("link")).toHaveCount(0);

      const map = card.getByRole("link", { name: "เปิดแผนที่", exact: true });
      const call = card.getByRole("link", { name: `โทร ${VENUE.phone}`, exact: true });
      const line = card.getByRole("link", { name: "LINE", exact: true });
      await expect(map).toHaveAttribute("target", "_blank");
      await expect(call).toHaveAttribute("href", `tel:${VENUE.phone}`);
      await expect(line).toHaveAttribute("href", VENUE.lineOaUrl);
      await expect(line).toHaveAttribute("target", "_blank");
      const lastRow = await boxOf(rows.nth(3));
      const [mapBox, callBox, lineBox] = [await boxOf(map), await boxOf(call), await boxOf(line)];
      expect(mapBox.y).toBeGreaterThanOrEqual(lastRow.y + lastRow.height);
      expect(callBox.x).toBeGreaterThan(mapBox.x);
      expect(lineBox.x).toBeGreaterThan(callBox.x);
      for (const url of [VENUE.lineOaUrl, VENUE.instagram, VENUE.facebook, `tel:${VENUE.phone}`]) {
        await expect(contact.locator(`a[href="${url}"]`)).toHaveCount(1);
      }

      const hours = region(page, "เวลาเปิด");
      await expect(hours.getByText("วันนี้ พฤ. 18:00 – 02:00", { exact: true })).toBeVisible();
      const days = hours.getByRole("listitem");
      await expect(days).toHaveCount(7);
      for (const [index, label] of ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"].entries()) {
        await expect(days.nth(index)).toContainText(label);
      }
      expect(await weightOf(days.nth(4))).toBeGreaterThanOrEqual(600);
      expect(await weightOf(days.nth(0))).toBeLessThan(600);

      const [contactBox, hoursBox] = [await boxOf(card), await boxOf(hours)];
      expect(Math.abs(hoursBox.y - contactBox.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(hoursBox.height - contactBox.height)).toBeLessThanOrEqual(1);
      expect(hoursBox.x).toBeGreaterThan(contactBox.x + contactBox.width - 1);
      expect(Math.abs(hoursBox.width - 320)).toBeLessThanOrEqual(1);
      expect(await mainFits(page)).toBe(true);
      await contact.screenshot({ path: `${PROOF}/AC5-contact-hours-${width}.png` });
    });
  }

  test("AC 6 — the cards stack at 390, contact first", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await visit(page, "/events");
    await settled(page);
    await expect(contactCard(page).getByRole("listitem")).toHaveCount(4);
    const contactBox = await boxOf(contactCard(page));
    const hoursBox = await boxOf(region(page, "เวลาเปิด"));
    expect(hoursBox.y).toBeGreaterThanOrEqual(contactBox.y + contactBox.height);
    expect(Math.abs(hoursBox.width - contactBox.width)).toBeLessThanOrEqual(1);
    expect(await mainFits(page)).toBe(true);
    await region(page, CONTACT_HEADING).screenshot({ path: `${PROOF}/AC6-contact-hours-390.png` });
  });
});

test.describe("AC 7 — no hours set", () => {
  for (const control of ["noHours", "noHoursNull"] as const) {
    test(`AC 7 — ${control}: the hours card stays and says so`, async ({ page }) => {
      await visit(page, "/events", { [control]: true });
      const hours = region(page, "เวลาเปิด");
      await expect(hours.getByText(NO_HOURS, { exact: true })).toBeVisible();
      await expect(hours.getByRole("listitem")).toHaveCount(0);
      await expect(hours.getByText(/^วันนี้/)).toHaveCount(0);
      await expect(page.getByText(/เปิดอยู่|ปิดอยู่|เปิดวันนี้/)).toHaveCount(0);
      await settled(page);
      const [contactBox, hoursBox] = [await boxOf(contactCard(page)), await boxOf(hours)];
      expect(Math.abs(hoursBox.y - contactBox.y)).toBeLessThanOrEqual(1);
      expect(hoursBox.x).toBeGreaterThan(contactBox.x);
      await region(page, CONTACT_HEADING).screenshot({ path: `${PROOF}/AC7-contact-hours-${control}.png` });
    });
  }
});

test.describe("AC 8 — the footer name", () => {
  const cases: { name: string; controls: PublicControls; slug: string }[] = [
    { name: VENUE.name, controls: {}, slug: "stored-upper" },
    { name: VENUE.mixedName, controls: { mixedCaseName: true }, slug: "stored-mixed" },
  ];
  for (const { name, controls, slug } of cases) {
    test(`AC 8 — "${name}" is shown upper-case and kept as stored`, async ({ page }) => {
      await visit(page, "/events", controls);
      const footer = page.getByRole("contentinfo");
      await expect(footer).toContainText(`© ${name} · ${VENUE.address}`);
      await expect(footer.getByText(name, { exact: true })).toHaveCSS("text-transform", "uppercase");
      await expect(banner(page).getByRole("link", { name, exact: true })).toHaveCSS("text-transform", "uppercase");
      await footer.screenshot({ path: `${PROOF}/AC8-footer-${slug}.png` });
    });
  }
});
