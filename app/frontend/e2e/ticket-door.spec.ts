import { expect, test, type Page, type Request } from "@playwright/test";

// BRIEF-147 AC 1–7, 11 — the POS door on the MSW mocks (§9 P-10). Clock: ส. 12 ธ.ค. 2569 20:30 Bangkok.
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

type Role = "staff" | "menu_writer";

interface DoorControls {
  checkInDelayMs?: number;
}

const NOW = new Date("2026-12-12T13:30:00Z");
const PROOF = "../../.field-kit/proof";
const DOOR = "/pos/reservations/door";
// The public Vinyl Night vol.3 (public-site.ts publicEventId(2)).
const EVENT = "e1500000-0000-4000-8000-000000000002";
const VINYL = "Vinyl Night vol.3";

async function asRole(page: Page, role: Role) {
  await page.addInitScript((value) => sessionStorage.setItem("pos-mock-role", value), role);
}

async function preset(page: Page, controls: DoorControls) {
  await page.addInitScript((value) => sessionStorage.setItem("mock-ticket-door", value), JSON.stringify(controls));
}

async function visit(page: Page, path: string) {
  await page.clock.setFixedTime(NOW);
  await page.goto(path);
}

/** Every door API call the page makes, in order. */
function doorCalls(page: Page): Request[] {
  const calls: Request[] = [];
  page.on("request", (request) => {
    if (/\/api\/tickets\/(check-in|search|door-summary)/.test(request.url())) calls.push(request);
  });
  return calls;
}

const checkIns = (calls: Request[]) =>
  calls.filter((call) => call.method() === "POST" && new URL(call.url()).pathname.endsWith("/api/tickets/check-in"));
const searches = (calls: Request[]) =>
  calls.filter((call) => new URL(call.url()).pathname.endsWith("/api/tickets/search"));

const tabs = (page: Page) => page.getByRole("tablist", { name: "การจอง" }).getByRole("tab");
const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const eventSelect = (page: Page) => page.getByRole("button", { name: /งานวันนี้/ });
const counter = (page: Page) => page.getByRole("group", { name: "เข้างาน / ขาย" });
const mode = (page: Page, name: "ตรวจรหัส" | "ค้นชื่อ / เบอร์") => page.getByRole("radio", { name, exact: true });
const codeCard = (page: Page) => page.getByRole("region", { name: "ตรวจรหัส", exact: true });
const codeInput = (page: Page) => page.getByRole("textbox", { name: "รหัสตั๋ว", exact: true });
const checkButton = (page: Page) => page.getByRole("button", { name: "ตรวจ", exact: true });
const result = (page: Page) => codeCard(page).getByRole("status", { name: "ผลตรวจ" });
const nextButton = (page: Page) => page.getByRole("button", { name: /^ใบถัดไป/ });
const searchCard = (page: Page) => page.getByRole("region", { name: "ค้นชื่อ / เบอร์", exact: true });
const searchInput = (page: Page) => page.getByRole("searchbox", { name: "ค้นชื่อ / เบอร์", exact: true });
const rows = (page: Page) => page.getByRole("list", { name: "ผลค้นหา" }).getByRole("listitem");
const row = (page: Page, code: string) => rows(page).filter({ hasText: code });
const toast = (page: Page, title: string) => page.getByRole("alertdialog", { name: title, exact: true });

async function openDoor(page: Page) {
  await visit(page, DOOR);
  await expect(heading(page)).toHaveText("ตรวจตั๋วที่ประตู (สำรอง)");
  await expect(counter(page)).toContainText("72 / 80");
}

async function checkIn(page: Page, code: string) {
  await codeInput(page).fill(code);
  await codeInput(page).press("Enter");
}

interface Outcome {
  tone: "success" | "danger" | "warning" | "neutral";
  badge: string;
  code: string;
  title: string;
  body: string;
}

async function expectResult(page: Page, outcome: Outcome) {
  const card = result(page);
  await expect(card).toContainText(outcome.code);
  await expect(card).toHaveAttribute("data-tone", outcome.tone);
  await expect(card.getByText(outcome.badge, { exact: true })).toBeVisible();
  await expect(card.getByText(outcome.title, { exact: true })).toBeVisible();
  await expect(card.getByText(outcome.body, { exact: true })).toBeVisible();
}

const VALID_FIRST: Outcome = {
  tone: "success",
  badge: "ใช้ได้",
  code: "K7Q2MD",
  title: "คุณบี · ใบที่ 1 / 2",
  body: "เช็กอินแล้ว 20:14 · Vinyl Night vol.3 · อีก 1 ใบยังไม่เข้า",
};

async function mainFits(page: Page) {
  await expect.poll(() => page.locator("main").evaluate((main) => main.scrollWidth - main.clientWidth)).toBeLessThanOrEqual(0);
}

test.describe("AC 1 — sub-tab and permission", () => {
  test("owner: three sub-tabs, ตรวจตั๋ว opens the door", async ({ page }) => {
    await visit(page, "/pos/reservations");
    await expect(tabs(page)).toHaveText(["การจอง", "อีเวนต์", "ตรวจตั๋ว"]);
    await tabs(page).nth(2).click();
    await expect(page).toHaveURL(/\/pos\/reservations\/door/);
    await expect(tabs(page).nth(2)).toHaveAttribute("aria-selected", "true");
    await expect(heading(page)).toHaveText("ตรวจตั๋วที่ประตู (สำรอง)");
  });

  test("staff: การจอง and ตรวจตั๋ว", async ({ page }) => {
    await asRole(page, "staff");
    await visit(page, "/pos/reservations");
    await expect(tabs(page)).toHaveText(["การจอง", "ตรวจตั๋ว"]);
    await tabs(page).nth(1).click();
    await expect(page).toHaveURL(/\/pos\/reservations\/door/);
    await expect(heading(page)).toHaveText("ตรวจตั๋วที่ประตู (สำรอง)");
    await page.screenshot({ path: `${PROOF}/AC1-door-staff-tabs.png` });
  });

  test("menu_writer: denied, no door request", async ({ page }) => {
    await asRole(page, "menu_writer");
    const calls = doorCalls(page);
    await visit(page, DOOR);
    await expect(page.getByText("บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้")).toBeVisible();
    expect(calls).toEqual([]);
    await page.screenshot({ path: `${PROOF}/AC1-door-denied.png` });
  });
});

test.describe("AC 2 — idle", () => {
  test("header, event, counter, code card and the scan hint", async ({ page }) => {
    await openDoor(page);
    await expect(page.getByRole("navigation", { name: "ตำแหน่งหน้า" })).toHaveText("การจอง › ตรวจตั๋ว");
    await expect(page.getByText("Vinyl Night vol.3 กำลังดำเนินการ", { exact: true })).toBeVisible();
    await expect(eventSelect(page)).toContainText("Vinyl Night vol.3 · ส. 12 ธ.ค.");
    await expect(counter(page)).toContainText("เข้างาน / ขาย");
    await expect(mode(page, "ตรวจรหัส")).toBeChecked();
    await expect(mode(page, "ค้นชื่อ / เบอร์")).not.toBeChecked();
    await expect(codeCard(page).getByRole("heading", { name: "ตรวจรหัส" })).toBeVisible();
    await expect(codeCard(page).getByText("พิมพ์รหัส 6 ตัวจากหน้าจอลูกค้า", { exact: true })).toBeVisible();
    await expect(codeInput(page)).toHaveAttribute("placeholder", "เช่น K7Q2MD");
    await expect(checkButton(page)).toBeVisible();
    await expect(page.getByText("สแกนผ่านแอปพนักงาน · หน้านี้สำหรับพิมพ์รหัสหรือค้นชื่อ", { exact: true })).toBeVisible();
    await expect(result(page)).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC2-door-idle-1280.png` });
  });
});

test.describe("AC 3–4 — a valid ticket, then ใบถัดไป", () => {
  test("pending, result, toast, counter and the buyer's next ticket", async ({ page }) => {
    await preset(page, { checkInDelayMs: 500 });
    const calls = doorCalls(page);
    await openDoor(page);

    await codeInput(page).pressSequentially("k7q2md");
    await codeInput(page).press("Enter");
    await expect(page.getByRole("button", { name: "กำลังตรวจ…", exact: true })).toBeDisabled();
    await expect(codeInput(page)).toHaveValue("K7Q2MD");

    await expectResult(page, VALID_FIRST);
    await expect(nextButton(page)).toHaveText("ใบถัดไป (K7Q2ME)");
    await expect(toast(page, "เช็กอิน K7Q2MD แล้ว")).toContainText("คุณบี · ใบที่ 1 / 2");
    await expect(counter(page)).toContainText("73 / 80");
    await expect(codeInput(page)).toHaveValue("");
    await expect(codeInput(page)).toBeFocused();
    await expect(page.getByText("สแกนผ่านแอปพนักงาน")).toHaveCount(0);
    expect(checkIns(calls).map((call) => call.postDataJSON())).toEqual([{ eventId: EVENT, code: "K7Q2MD" }]);
    await page.screenshot({ path: `${PROOF}/AC3-door-valid-1280.png` });

    await nextButton(page).click();
    await expectResult(page, {
      tone: "success",
      badge: "ใช้ได้",
      code: "K7Q2ME",
      title: "คุณบี · ใบที่ 2 / 2",
      body: `เช็กอินแล้ว 20:14 · ${VINYL}`,
    });
    await expect(counter(page)).toContainText("74 / 80");
    await expect(nextButton(page)).toHaveCount(0);
    expect(checkIns(calls).map((call) => call.postDataJSON())).toEqual([
      { eventId: EVENT, code: "K7Q2MD" },
      { eventId: EVENT, code: "K7Q2ME" },
    ]);
    await page.screenshot({ path: `${PROOF}/AC4-door-next-ticket-1280.png` });
  });
});

test.describe("AC 5 — refusals", () => {
  test("used, wrong event, not found, bad format", async ({ page }) => {
    const calls = doorCalls(page);
    await openDoor(page);
    await checkIn(page, "K7Q2MD");
    await expectResult(page, VALID_FIRST);

    await checkIn(page, "K7Q2MD");
    await expectResult(page, {
      tone: "danger",
      badge: "ใช้แล้ว",
      code: "K7Q2MD",
      title: "ตั๋วนี้เข้างานไปแล้ว",
      body: "เช็กอิน 20:14 โดย แนน — ถ้าลูกค้ายืนยันว่ายังไม่เข้า ให้เรียกผู้จัดการ",
    });
    await expect(nextButton(page)).toHaveCount(0);
    await expect(codeInput(page)).toHaveValue("");
    await expect(codeInput(page)).toBeFocused();
    await page.screenshot({ path: `${PROOF}/AC5-door-used.png` });

    await checkIn(page, "P4X9TA");
    await expectResult(page, {
      tone: "warning",
      badge: "ผิดงาน",
      code: "P4X9TA",
      title: "ตั๋วของงานอื่น",
      body: "Vinyl Night vol.2 · ส. 14 พ.ย. 2569 — ใช้คืนนี้ไม่ได้",
    });
    await page.screenshot({ path: `${PROOF}/AC5-door-wrong-event.png` });

    await checkIn(page, "K7Q2NX");
    await expectResult(page, {
      tone: "neutral",
      badge: "ไม่พบ",
      code: "K7Q2NX",
      title: "ไม่พบรหัสนี้",
      body: "ตรวจตัวอักษรอีกครั้ง (รหัสไม่มี I, O, 0, 1) หรือค้นจากชื่อ / เบอร์",
    });
    await page.screenshot({ path: `${PROOF}/AC5-door-not-found.png` });

    await page.getByRole("button", { name: "ค้นชื่อแทน", exact: true }).click();
    await expect(mode(page, "ค้นชื่อ / เบอร์")).toBeChecked();
    await expect(searchInput(page)).toHaveValue("");
    await expect(searchInput(page)).toBeFocused();

    await mode(page, "ตรวจรหัส").click();
    const sent = checkIns(calls).length;
    await checkIn(page, "AB1");
    await expect(page.getByText("รหัสตั๋วต้องมี 6 ตัว", { exact: true })).toBeVisible();
    expect(checkIns(calls)).toHaveLength(sent);
    await page.screenshot({ path: `${PROOF}/AC5-door-bad-format.png` });
  });
});

test.describe("AC 6–7 — search by name or phone", () => {
  /** K7Q2MD is in, then the door switches to search. */
  async function openSearch(page: Page) {
    await openDoor(page);
    await checkIn(page, "K7Q2MD");
    await expectResult(page, VALID_FIRST);
    await mode(page, "ค้นชื่อ / เบอร์").click();
    await expect(searchInput(page)).toBeVisible();
  }

  test("one request per term, rows with their status, and the empty hint", async ({ page }) => {
    const calls = doorCalls(page);
    await openSearch(page);
    await expect(searchCard(page).getByRole("heading", { name: "ค้นชื่อ / เบอร์" })).toBeVisible();
    await expect(searchCard(page).getByText("เมื่อพิมพ์รหัสไม่ได้", { exact: true })).toBeVisible();
    await expect(searchInput(page)).toHaveAttribute("placeholder", "ชื่อ หรือ 4 ตัวท้ายของเบอร์");

    await searchInput(page).pressSequentially("บี");
    await expect(rows(page)).toHaveCount(3);
    await expect(rows(page)).toHaveText([/K7Q2MD/, /K7Q2ME/, /M2R8TC/]);
    for (const part of ["คุณบี", "•••• 4421"]) await expect(row(page, "K7Q2MD")).toContainText(part);
    await expect(row(page, "K7Q2MD").locator('[data-tone="neutral"]')).toHaveText("ใช้แล้ว");
    await expect(row(page, "K7Q2MD").getByRole("button", { name: "เช็กอิน" })).toHaveCount(0);
    for (const part of ["คุณบี", "•••• 4421"]) await expect(row(page, "K7Q2ME")).toContainText(part);
    await expect(row(page, "K7Q2ME").locator('[data-tone="success"]')).toHaveText("ใช้ได้");
    await expect(row(page, "K7Q2ME").getByRole("button", { name: "เช็กอิน" })).toBeVisible();
    for (const part of ["คุณบีม", "•••• 0917"]) await expect(row(page, "M2R8TC")).toContainText(part);
    await expect(row(page, "M2R8TC").locator('[data-tone="success"]')).toHaveText("ใช้ได้");
    await expect(row(page, "M2R8TC").getByRole("button", { name: "เช็กอิน" })).toBeVisible();
    expect(searches(calls).map((call) => new URL(call.url()).searchParams.get("q"))).toEqual(["บี"]);
    expect(new URL(searches(calls)[0]!.url()).searchParams.get("eventId")).toBe(EVENT);
    await page.screenshot({ path: `${PROOF}/AC6-door-search-1280.png` });

    await searchInput(page).fill("");
    await searchInput(page).pressSequentially("ปิยะ");
    await expect(
      page.getByText('ไม่พบผู้ซื้อชื่อ "ปิยะ" ในงานนี้ — ลองเบอร์โทร หรือให้ลูกค้าเปิดลิงก์ตั๋ว', { exact: true }),
    ).toBeVisible();
    expect(searches(calls).map((call) => new URL(call.url()).searchParams.get("q"))).toEqual(["บี", "ปิยะ"]);
    await page.screenshot({ path: `${PROOF}/AC6-door-search-empty.png` });
  });

  test("เช็กอิน on a row checks in and shows the result in code mode", async ({ page }) => {
    const calls = doorCalls(page);
    await openSearch(page);
    await searchInput(page).pressSequentially("บี");
    await row(page, "K7Q2ME").getByRole("button", { name: "เช็กอิน" }).click();

    await expect(mode(page, "ตรวจรหัส")).toBeChecked();
    await expectResult(page, {
      tone: "success",
      badge: "ใช้ได้",
      code: "K7Q2ME",
      title: "คุณบี · ใบที่ 2 / 2",
      body: `เช็กอินแล้ว 20:14 · ${VINYL}`,
    });
    expect(checkIns(calls).map((call) => call.postDataJSON())).toEqual([
      { eventId: EVENT, code: "K7Q2MD" },
      { eventId: EVENT, code: "K7Q2ME" },
    ]);
    await page.screenshot({ path: `${PROOF}/AC7-door-checkin-from-search.png` });
  });
});

test.describe("AC 11 — door viewports", () => {
  test("1024: search", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await openDoor(page);
    await mode(page, "ค้นชื่อ / เบอร์").click();
    await searchInput(page).pressSequentially("บี");
    await expect(rows(page)).toHaveCount(3);
    await mainFits(page);
    await page.screenshot({ path: `${PROOF}/AC11-door-search-1024.png` });
  });

  test("390: valid, then search", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openDoor(page);
    await expect(page.getByText("กำลังดำเนินการ", { exact: true })).toBeVisible();
    await checkIn(page, "K7Q2MD");
    await expectResult(page, VALID_FIRST);
    await mainFits(page);
    await page.screenshot({ path: `${PROOF}/AC11-door-valid-390.png`, fullPage: true });

    await mode(page, "ค้นชื่อ / เบอร์").click();
    await searchInput(page).pressSequentially("บี");
    await expect(rows(page)).toHaveCount(3);
    await mainFits(page);
    await page.screenshot({ path: `${PROOF}/AC11-door-search-390.png`, fullPage: true });
  });
});
