import { expect, test, type Page } from "@playwright/test";

// BRIEF-116 AC 13–16, 18 — booking warnings, floor tiles and narrow layouts on the MSW mocks (§6 fixtures).
// The clock is installed (it advances), so fastForward can move the POS to 20:25 (precedent customer-pay.spec.ts).
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

type ReservationsControl = { kind: "layout"; layout: "bookings" | null } | { kind: "extraSoonAt2025" };

const START = new Date("2026-12-10T12:56:00Z"); // พฤ. 10 ธ.ค. 19:56 Bangkok
const PROOF = "../../.field-kit/proof";
const STORAGE = "pos-mock-reservations";
// One bell = three notes = three oscillators (chime.ts TUNES.bell).
const BELL_OSCILLATORS = 3;

async function preset(page: Page, controls: ReservationsControl[]) {
  await page.addInitScript(
    ([key, value]) => sessionStorage.setItem(key, value),
    [STORAGE, JSON.stringify(controls)] as const,
  );
}

/** Counts every oscillator the page creates, so a chime is observable without listening to audio. */
async function countOscillators(page: Page) {
  await page.addInitScript(() => {
    const counter = window as unknown as { __oscillators: number };
    counter.__oscillators = 0;
    const original = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function createOscillator(this: AudioContext) {
      counter.__oscillators += 1;
      return original.call(this);
    };
  });
}

const oscillators = (page: Page) => page.evaluate(() => (window as unknown as { __oscillators: number }).__oscillators);

async function mute(page: Page) {
  await page.addInitScript(() => localStorage.setItem("bar.pos.sound", "off"));
}

async function open(page: Page, path: string, controls: ReservationsControl[] = []) {
  await preset(page, [{ kind: "layout", layout: "bookings" }, ...controls]);
  await countOscillators(page);
  await page.clock.install({ time: START });
  await page.goto(path);
}

const list = (page: Page) => page.getByRole("table", { name: "รายการจอง" });
const rows = (page: Page) => list(page).getByRole("row").filter({ hasNot: page.getByRole("columnheader") });
const row = (page: Page, guest: string) => rows(page).filter({ has: page.getByText(guest, { exact: true }) });
const counter = (page: Page, n: number) => page.getByRole("banner").getByRole("button", { name: `การจองต้องดู ${n}`, exact: true });
const bookingToasts = (page: Page) => page.getByRole("alertdialog").filter({ hasText: /อีก 5 นาที|เลยเวลาปล่อย/ });
const toast = (page: Page, title: string) => page.getByRole("alertdialog", { name: title, exact: true });
const drawer = (page: Page, n: number) => page.getByRole("dialog", { name: `การจองต้องดู · ${n}`, exact: true });
/** The floor tile around a seat's button (the booking line sits beside the button, not inside it). */
const tile = (page: Page, label: string) => page.getByRole("button", { name: label, exact: true }).locator("xpath=..");

async function openBookingsAt1956(page: Page, controls: ReservationsControl[] = []) {
  await open(page, "/pos/reservations", controls);
  await expect(page.getByRole("heading", { level: 1, name: "การจอง · พฤ. 10 ธ.ค." })).toBeVisible();
  await expect(rows(page).first()).toBeVisible();
}

test.describe("AC 13 — warned rows and the counter", () => {
  test("late and soon rows carry badges, sort to the top, the counter reads 2", async ({ page }) => {
    await openBookingsAt1956(page);
    await expect(rows(page).nth(0)).toContainText("คุณเอฟ");
    await expect(rows(page).nth(0)).toContainText("เลยเวลาปล่อย");
    await expect(rows(page).nth(1)).toContainText("คุณบี");
    await expect(rows(page).nth(1)).toContainText("อีก 5 นาที");
    await expect(row(page, "คุณเอ")).not.toContainText(/อีก 5 นาที|เลยเวลาปล่อย/);
    await expect(counter(page, 2)).toBeVisible();
    await expect(counter(page, 2)).toContainText("การจอง");
    await expect(counter(page, 2)).toContainText("2");
    await page.screenshot({ path: `${PROOF}/AC13-warnings-rows.png` });
  });
});

test.describe("AC 14 — one Toast and one chime per change", () => {
  test("first load: one Toast for the most urgent + the rest, no chime before a gesture", async ({ page }) => {
    await openBookingsAt1956(page);
    const first = toast(page, "เลยเวลาปล่อย · T7 คุณเอฟ");
    await expect(first).toBeVisible();
    await expect(first).toContainText("+1 การจองต้องดู");
    await expect(bookingToasts(page)).toHaveCount(1);
    await page.screenshot({ path: `${PROOF}/AC14-first-load-toast.png` });
    expect(await oscillators(page)).toBe(0);
  });

  test("after a click, a row entering soon at 20:25 → one Toast and one chime", async ({ page }) => {
    await openBookingsAt1956(page);
    await expect(toast(page, "เลยเวลาปล่อย · T7 คุณเอฟ")).toBeVisible();
    await page.getByRole("heading", { level: 1 }).click();
    const before = await oscillators(page);
    await page.clock.fastForward("29:00");
    const next = toast(page, "อีก 5 นาที · C3 + C4 คุณซี");
    await expect(next).toBeVisible();
    await expect(next).not.toContainText("การจองต้องดู");
    await expect(bookingToasts(page)).toHaveCount(1);
    await expect.poll(() => oscillators(page)).toBe(before + BELL_OSCILLATORS);
    await page.screenshot({ path: `${PROOF}/AC14-soon-toast.png` });
  });

  test("three rows in one tick → one Toast for the most urgent + '+2', one chime", async ({ page }) => {
    await openBookingsAt1956(page, [{ kind: "extraSoonAt2025" }]);
    await expect(toast(page, "เลยเวลาปล่อย · T7 คุณเอฟ")).toBeVisible();
    await page.getByRole("heading", { level: 1 }).click();
    const before = await oscillators(page);
    await page.clock.fastForward("29:00");
    const next = toast(page, "อีก 5 นาที · C3 + C4 คุณซี");
    await expect(next).toContainText("+2 การจองต้องดู");
    await expect(bookingToasts(page)).toHaveCount(1);
    await expect.poll(() => oscillators(page)).toBe(before + BELL_OSCILLATORS);
    await expect(counter(page, 4)).toBeVisible();
  });

  test("muted: the Toast still shows, no chime", async ({ page }) => {
    await mute(page);
    await openBookingsAt1956(page);
    await page.getByRole("heading", { level: 1 }).click();
    await page.clock.fastForward("29:00");
    await expect(toast(page, "อีก 5 นาที · C3 + C4 คุณซี")).toBeVisible();
    expect(await oscillators(page)).toBe(0);
  });
});

test.describe("AC 15 — counter drawer", () => {
  test("drawer lists the warned rows with their actions; an extend updates the list and the counter", async ({ page }) => {
    await openBookingsAt1956(page);
    await counter(page, 2).click();
    const sheet = drawer(page, 2);
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText("เรียงตามความเร่ง · เสียงเตือน 1 ครั้งต่อการเปลี่ยนสถานะ (แบบเดียวกับกระดิ่งเรียกพนักงาน)")).toBeVisible();
    await expect(sheet.getByText("คุณเอฟ", { exact: true })).toBeVisible();
    await expect(sheet.getByText("คุณบี", { exact: true })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "ลูกค้ามาแล้ว" })).toHaveCount(2);
    await expect(sheet.getByRole("button", { name: "เพิ่มเติม คุณบี (แก้ไข · ยกเลิก)" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC15-drawer.png` });

    const late = sheet.getByRole("button", { name: "ขยายเวลา" }).first();
    await late.click();
    await page.getByRole("menu", { name: "ขยายเวลา" }).getByRole("menuitem", { name: /\+30 นาที\s*ถึง 20:15/ }).click();
    await expect(page.getByRole("alertdialog", { name: "ขยายเวลาแล้ว · ปล่อย 20:15", exact: true })).toBeVisible();
    await expect(drawer(page, 1)).toBeVisible();
    await expect(counter(page, 1)).toBeVisible();
    await expect(row(page, "คุณเอฟ")).toContainText("ปล่อย 20:15");
  });
});

test.describe("AC 16 — floor tiles", () => {
  test("booking lines and badges on the tiles; the tile button is unchanged", async ({ page }) => {
    await open(page, "/pos/tables");
    await expect(page.getByRole("button", { name: "T5", exact: true })).toBeVisible();

    await expect(tile(page, "T2")).toContainText("จอง 20:00 · คุณบี 6 คน (รวม T3)");
    await expect(tile(page, "T2")).toContainText("อีก 5 นาที");
    await expect(tile(page, "T3")).toContainText("จอง 20:00 · คุณบี 6 คน (รวม T2)");
    await expect(tile(page, "T3")).toContainText("อีก 5 นาที");
    await expect(tile(page, "T7")).toContainText("จอง 19:00 · คุณเอฟ · ปล่อย 19:45");
    await expect(tile(page, "T7")).toContainText("เลยเวลาปล่อย");
    await expect(tile(page, "T5")).toContainText("จอง 19:30 · คุณเอ 4 คน");
    await expect(tile(page, "T5")).not.toContainText(/อีก 5 นาที|เลยเวลาปล่อย/);
    await expect(tile(page, "C3")).toContainText("จอง 20:30 · คุณซี 2 คน (รวม C4)");
    await expect(tile(page, "C4")).toContainText("จอง 20:30 · คุณซี 2 คน (รวม C3)");
    for (const label of ["C1", "C2", "T4", "T6"]) await expect(tile(page, label)).not.toContainText("จอง ");
    await page.screenshot({ path: `${PROOF}/AC16-floor-tiles.png`, fullPage: true });

    await page.getByRole("button", { name: "T5", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "เปิดโต๊ะ" })).toBeVisible();
  });
});

test.describe("AC 18 — 1024 and 390", () => {
  test("1024: the deposit joins the ที่นั่ง column", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await openBookingsAt1956(page);
    await expect(list(page).getByRole("columnheader", { name: "มัดจำ" })).toHaveCount(0);
    await expect(row(page, "คุณบี")).toContainText("T2 + T3 · มัดจำ ฿600 จ่ายแล้ว");
    await page.screenshot({ path: `${PROOF}/AC18-bookings-1024.png` });
  });

  test("1280: the deposit has its own column", async ({ page }) => {
    await openBookingsAt1956(page);
    await expect(list(page).getByRole("columnheader", { name: "มัดจำ" })).toBeVisible();
  });

  test("390: cards with the action group, menus and drawer as sheets, floor in 2 columns, main fits", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, "/pos/reservations");
    const cards = page.getByRole("list", { name: "รายการจอง" });
    const b = cards.getByRole("listitem").filter({ has: page.getByText("คุณบี", { exact: true }) });
    await expect(b.getByRole("button", { name: "ลูกค้ามาแล้ว" })).toBeVisible();
    await expect(b.getByRole("button", { name: "ขยายเวลา" })).toBeVisible();
    await expect(b.getByRole("button", { name: "เพิ่มเติม คุณบี (แก้ไข · ยกเลิก)" })).toBeVisible();
    await expect(page.getByRole("banner").getByRole("button", { name: "การจองต้องดู 2", exact: true })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC18-bookings-390.png`, fullPage: true });
    expect(await page.locator("main").evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true);

    await b.getByRole("button", { name: "ขยายเวลา" }).click();
    await expect(page.getByRole("menuitem", { name: /\+15 นาที\s*ถึง 21:45/ })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC18-extend-sheet-390.png` });
    await page.keyboard.press("Escape");
    await b.getByRole("button", { name: "เพิ่มเติม คุณบี (แก้ไข · ยกเลิก)" }).click();
    await expect(page.getByRole("menuitem", { name: "ยกเลิกการจอง" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC18-more-sheet-390.png` });
    await page.keyboard.press("Escape");

    await page.getByRole("banner").getByRole("button", { name: "การจองต้องดู 2", exact: true }).click();
    await expect(drawer(page, 2)).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC18-drawer-390.png` });
    await page.keyboard.press("Escape");

    await page.goto("/pos/tables");
    await expect(page.getByRole("button", { name: "T5", exact: true })).toBeVisible();
    const lefts = await Promise.all(
      ["T2", "T3", "T4", "T5"].map(async (label) => (await page.getByRole("button", { name: label, exact: true }).boundingBox())?.x ?? -1),
    );
    expect(new Set(lefts.map((x) => Math.round(x))).size).toBe(2);
    expect(await page.locator("main").evaluate((main) => main.scrollWidth <= main.clientWidth)).toBe(true);
    await page.screenshot({ path: `${PROOF}/AC18-floor-390.png`, fullPage: true });
  });
});
