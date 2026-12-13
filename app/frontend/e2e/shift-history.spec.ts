import { expect, test, type Locator, type Page } from "@playwright/test";

// BRIEF-133 AC 4–13 — shift history + closed summary + review in the back office, on the MSW mocks (§6 fixture, P-5).
// Clock: 2026-12-10 09:20 Bangkok (the board's owner clock). Business day cut-off 06:00 → today = 2026-12-10.
test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });

type ShiftKind =
  | "state-none"
  | "state-open"
  | "delay"
  | "closeNoShift"
  | "historyEmpty"
  | "historyError"
  | "detailNotFound"
  | "detailError"
  | "reviewError"
  | "reviewNotClosed";

type Role = "owner" | "manager" | "staff" | "reports_reader";

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
}

const NOW = new Date("2026-12-10T02:20:00Z");
const PROOF = "../../.field-kit/proof";
const SHIFT_STORAGE = "pos-mock-shift";
const VENUE_STORAGE = "pos-mock-venue";
const HISTORY = "/pos/reports/shifts";

// §6 fixture ids (mocks/shift-fixture.ts exports the same as HISTORY_IDS).
const IDS = {
  d9: "5e000000-0000-4000-8000-000000000009",
  d8: "5e000000-0000-4000-8000-000000000008",
  d7: "5e000000-0000-4000-8000-000000000007",
  d6: "5e000000-0000-4000-8000-000000000006",
  d5: "5e000000-0000-4000-8000-000000000005",
  open: "5e000000-0000-4000-8000-000000000010",
};

async function asRole(page: Page, role: Role) {
  await page.addInitScript((value) => sessionStorage.setItem("pos-mock-role", value), role);
}

/** P-5: controls set before the first page load (the mocks read sessionStorage per request). */
async function preset(page: Page, kinds: ShiftKind[], venue: { shiftCloseEnabled: boolean } | null = null) {
  await page.addInitScript(
    ([key, value]) => sessionStorage.setItem(key, value),
    [SHIFT_STORAGE, JSON.stringify(kinds.map((kind) => ({ kind })))] as const,
  );
  if (venue === null) return;
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key, value), [VENUE_STORAGE, JSON.stringify(venue)] as const);
}

async function visit(page: Page, path: string) {
  await page.clock.setFixedTime(NOW);
  await page.goto(path);
}

async function logged(page: Page): Promise<WriteEntry[]> {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { shift?: unknown } }).__posMock?.shift))
    .toBe("object");
  return page.evaluate(() =>
    (window as unknown as { __posMock: { shift: { writes: () => WriteEntry[] } } }).__posMock.shift.writes(),
  );
}

/** P-5: the mock logs GET /shifts?from&to with its query. */
async function listQueries(page: Page): Promise<Array<{ from: string | null; to: string | null }>> {
  return (await logged(page))
    .filter((entry) => entry.method === "GET" && new URL(entry.url).pathname.endsWith("/api/shifts"))
    .map((entry) => {
      const params = new URL(entry.url).searchParams;
      return { from: params.get("from"), to: params.get("to") };
    });
}

async function reviews(page: Page, id: string): Promise<WriteEntry[]> {
  return (await logged(page)).filter(
    (entry) => entry.method === "POST" && new URL(entry.url).pathname.endsWith(`/api/shifts/${id}/review`),
  );
}

async function horizontalOverflow(page: Page): Promise<boolean> {
  return await page.locator("main").evaluate((main) => main.scrollWidth > main.clientWidth);
}

const historyHeading = (page: Page) => page.getByRole("heading", { level: 1, name: "ประวัติกะ", exact: true });
const historyList = (page: Page) => page.getByRole("list", { name: "กะที่ปิดแล้ว" });
const rows = (page: Page) => historyList(page).getByRole("listitem");
const row = (page: Page, date: string) => rows(page).filter({ has: page.getByText(date, { exact: true }) });
const rangeButton = (page: Page, label: string) =>
  page.getByRole("group", { name: "ช่วงเวลา" }).getByRole("button", { name: label, exact: true });
const chipGroup = (page: Page) => page.getByRole("group", { name: "ตัวกรองประวัติกะ" });
const chip = (page: Page, label: string, count: number) =>
  chipGroup(page).getByRole("button", { name: new RegExp(`^${label}\\s*${count}$`) });
const toast = (page: Page, title: string) => page.getByRole("alertdialog", { name: title, exact: true });
const reviewDialog = (page: Page) => page.getByRole("dialog", { name: "ตรวจทานกะ" });
const reviewButton = (page: Page) => page.getByRole("button", { name: "ตรวจทานกะนี้", exact: true });
const summaryHeading = (page: Page, date: string) =>
  page.getByRole("heading", { level: 1, name: `สรุปกะ · ${date}`, exact: true });
const card = (page: Page, title: string) => page.getByRole("region", { name: title, exact: true });

async function openHistory(page: Page, kinds: ShiftKind[] = [], role: Role = "owner") {
  await asRole(page, role);
  await preset(page, kinds);
  await visit(page, HISTORY);
  await expect(historyHeading(page)).toBeVisible();
}

async function openSummary(page: Page, id: string, kinds: ShiftKind[] = [], role: Role = "owner") {
  await asRole(page, role);
  await preset(page, kinds);
  await visit(page, `${HISTORY}/${id}`);
}

async function rowTexts(page: Page): Promise<string[]> {
  return rows(page).evaluateAll((items) => items.map((item) => (item.textContent ?? "").replace(/\s+/g, " ")));
}

test.describe("AC 4 — entry and permission", () => {
  for (const role of ["owner", "manager"] as const) {
    test(`${role}: รายงาน shows a ประวัติกะ link to the history`, async ({ page }) => {
      await asRole(page, role);
      await visit(page, "/pos/reports");
      await expect(page.getByRole("heading", { level: 1, name: "รายงาน" })).toBeVisible();
      const link = page.getByRole("link", { name: "ประวัติกะ", exact: true });
      await expect(link).toHaveAttribute("href", HISTORY);
      await link.click();
      await expect(page).toHaveURL(new RegExp(`${HISTORY}$`));
      await expect(historyHeading(page)).toBeVisible();
      if (role === "owner") await page.screenshot({ path: `${PROOF}/AC4-reports-history-link-1280.png` });
    });
  }

  test("reports:read without shift:manage: no ประวัติกะ link", async ({ page }) => {
    await asRole(page, "reports_reader");
    await visit(page, "/pos/reports");
    await expect(page.getByRole("heading", { level: 1, name: "รายงาน" })).toBeVisible();
    await expect(page.getByRole("link", { name: "ประวัติกะ", exact: true })).toHaveCount(0);
  });

  test("reports:read without shift:manage opening the history gets the shared Forbidden screen", async ({ page }) => {
    await asRole(page, "reports_reader");
    await visit(page, HISTORY);
    await expect(page.getByText("บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้")).toBeVisible();
  });

  test("staff opening the history gets the shared Forbidden screen", async ({ page }) => {
    await asRole(page, "staff");
    await visit(page, HISTORY);
    await expect(page.getByText("บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้")).toBeVisible();
    await expect(historyHeading(page)).toHaveCount(0);
  });
});

test.describe("AC 5–8 — history", () => {
  test("AC 5: default 30 วัน, one GET per range, closed shifts newest first with the row copy", async ({ page }) => {
    await openHistory(page);
    await expect(rangeButton(page, "30 วัน")).toHaveAttribute("aria-pressed", "true");
    await expect(rows(page)).toHaveCount(5);
    expect(await listQueries(page)).toEqual([{ from: "2026-11-11", to: "2026-12-10" }]);

    const texts = await rowTexts(page);
    expect(texts.map((text) => /(\d+ ธ\.ค\.)/.exec(text)?.[1])).toEqual(["9 ธ.ค.", "8 ธ.ค.", "7 ธ.ค.", "6 ธ.ค.", "5 ธ.ค."]);
    const d9 = row(page, "9 ธ.ค.");
    await expect(d9).toContainText("กะ 18:00");
    await expect(d9).toContainText("18:00 → 02:10 · ปิดโดย Beam");
    await expect(d9).toContainText("฿20,200.00");
    await expect(d9).toContainText("รอตรวจทาน");
    await expect(d9).toContainText("ยังไม่ตรวจ 1");
    const d8 = row(page, "8 ธ.ค.");
    await expect(d8).toContainText("18:00 → 01:40 · ปิดโดย แนน");
    await expect(d8).toContainText("฿16,950.00");
    await expect(d8).toContainText("ตรวจทานแล้ว");
    await expect(d8).toContainText("โดย เจ้าของ 9 ธ.ค.");
    const d7 = row(page, "7 ธ.ค.");
    await expect(d7).toContainText("฿22,400.00");
    await expect(d7).toContainText("รอตรวจทาน");
    await expect(d7).not.toContainText("ยังไม่ตรวจ");
    await expect(d7).not.toContainText(/(?<!ปิด)โดย /);
    await expect(page.getByText("กะ 10 ธ.ค.")).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC5-shift-history-1280.png` });

    await rangeButton(page, "7 วัน").click();
    await expect(rangeButton(page, "7 วัน")).toHaveAttribute("aria-pressed", "true");
    await expect(rows(page)).toHaveCount(5);
    await rangeButton(page, "90 วัน").click();
    await expect(rangeButton(page, "90 วัน")).toHaveAttribute("aria-pressed", "true");
    await expect(rows(page)).toHaveCount(5);
    await expect
      .poll(() => listQueries(page))
      .toEqual([
        { from: "2026-11-11", to: "2026-12-10" },
        { from: "2026-12-04", to: "2026-12-10" },
        { from: "2026-09-12", to: "2026-12-10" },
      ]);
  });

  test("AC 5: changing the range resets the chip to ทั้งหมด", async ({ page }) => {
    await openHistory(page);
    await chip(page, "รอตรวจทาน", 2).click();
    await expect(chip(page, "รอตรวจทาน", 2)).toHaveAttribute("aria-pressed", "true");
    await rangeButton(page, "7 วัน").click();
    await expect(chip(page, "ทั้งหมด", 5)).toHaveAttribute("aria-pressed", "true");
    await expect(chip(page, "รอตรวจทาน", 2)).toHaveAttribute("aria-pressed", "false");
    await expect(rows(page)).toHaveCount(5);
  });

  test("AC 6: chips count the loaded closed shifts and filter single-select", async ({ page }) => {
    await openHistory(page);
    await expect(chip(page, "ทั้งหมด", 5)).toHaveAttribute("aria-pressed", "true");
    await expect(chip(page, "รอตรวจทาน", 2)).toHaveAttribute("aria-pressed", "false");
    await expect(chip(page, "มีรายการยังไม่ตรวจ", 1)).toHaveAttribute("aria-pressed", "false");

    await chip(page, "รอตรวจทาน", 2).click();
    await expect(rows(page)).toHaveCount(2);
    expect((await rowTexts(page)).map((text) => /(\d+ ธ\.ค\.)/.exec(text)?.[1])).toEqual(["9 ธ.ค.", "7 ธ.ค."]);
    await expect(chip(page, "ทั้งหมด", 5)).toHaveAttribute("aria-pressed", "false");
    await page.screenshot({ path: `${PROOF}/AC6-shift-history-pending-1280.png` });

    await chip(page, "มีรายการยังไม่ตรวจ", 1).click();
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText("9 ธ.ค.");
    await expect(chip(page, "รอตรวจทาน", 2)).toHaveAttribute("aria-pressed", "false");

    await chip(page, "ทั้งหมด", 5).click();
    await expect(rows(page)).toHaveCount(5);
  });

  test("AC 7: no closed shift in range — empty state, chips at 0, ทั้งหมด still shown", async ({ page }) => {
    await openHistory(page, ["historyEmpty"]);
    await expect(page.getByRole("heading", { name: "ยังไม่มีกะที่ปิดแล้ว" })).toBeVisible();
    await expect(page.getByText("ปิดกะครั้งแรกแล้วสรุปจะมาอยู่ที่นี่ — เจ้าของดูและตรวจทานได้จากโทรศัพท์")).toBeVisible();
    await expect(chip(page, "ทั้งหมด", 0)).toBeVisible();
    await expect(chip(page, "รอตรวจทาน", 0)).toBeVisible();
    await expect(chip(page, "มีรายการยังไม่ตรวจ", 0)).toBeVisible();
    await expect(historyList(page)).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC7-shift-history-empty-1280.png` });
  });

  test("AC 7: a failed load — danger alert with retry, no chips or range", async ({ page }) => {
    await openHistory(page, ["historyError"]);
    const alert = page.getByRole("alert").filter({ hasText: "โหลดประวัติกะไม่สำเร็จ" });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("ตรวจการเชื่อมต่อแล้วลองอีกครั้ง");
    await expect(page.getByRole("button", { name: "ลองอีกครั้ง", exact: true })).toBeVisible();
    await expect(chipGroup(page)).toHaveCount(0);
    await expect(page.getByRole("group", { name: "ช่วงเวลา" })).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC7-shift-history-error-1280.png` });
    await page.getByRole("button", { name: "ลองอีกครั้ง", exact: true }).click();
    await expect.poll(async () => (await listQueries(page)).length).toBeGreaterThanOrEqual(2);
  });

  test("AC 7: skeleton rows while loading", async ({ page }) => {
    await openHistory(page, ["delay"]);
    await expect(page.locator('main [aria-busy="true"]').first()).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC7-shift-history-loading-1280.png` });
    await expect(rows(page)).toHaveCount(5);
  });

  test("AC 8: a row opens its summary", async ({ page }) => {
    await openHistory(page);
    await row(page, "9 ธ.ค.").getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`${HISTORY}/${IDS.d9}$`));
    await expect(summaryHeading(page, "9 ธ.ค.")).toBeVisible();
  });
});

test.describe("AC 9–11 — closed summary and review", () => {
  test("AC 9: the 9 ธ.ค. summary — head, money, hand-confirmed, close result, review card", async ({ page }) => {
    await openSummary(page, IDS.d9);
    await expect(summaryHeading(page, "9 ธ.ค.")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "ตำแหน่งหน้า" })).toHaveText("รายงาน › ประวัติกะ › กะ 9 ธ.ค.");
    await expect(page.getByText("รอตรวจทาน", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /ประวัติกะ/ }).first()).toHaveAttribute("href", HISTORY);

    const money = card(page, "เงินในกะ แยกตามช่องทาง");
    await expect(money).toContainText("18:00 → 02:10");
    for (const amount of ["฿18,400.00", "฿1,200.00", "฿600.00", "฿20,200.00"]) await expect(money).toContainText(amount);

    const manual = card(page, "โอนที่ยืนยันเอง");
    await expect(manual).toContainText("2 รายการ · ยังไม่ตรวจ 1");
    const t3 = manual.getByRole("listitem").filter({ hasText: "T3" });
    await expect(t3).toContainText("ตรวจแล้ว");
    await expect(t3).toContainText("Beam 02:01");
    const t9 = manual.getByRole("listitem").filter({ hasText: "T9" });
    await expect(t9).toContainText("ยังไม่ตรวจ");
    await expect(manual).toContainText("ปิดกะแล้วติ๊กเพิ่มไม่ได้ — รายการที่ยังไม่ตรวจคงสถานะนี้ (สรุปถูกล็อก)");
    await expect(manual.getByRole("checkbox")).toHaveCount(0);

    const result = card(page, "ผลตอนปิดกะ");
    await expect(result).toContainText("ปิดโดย Beam 02:10");
    await expect(result).toContainText("บิลค้าง 2 โต๊ะ ยกไปกะถัดไป");
    await expect(result).toContainText("สรุปถูกล็อกแล้ว");
    await expect(result).toContainText("ตัวเลขไม่เปลี่ยนแม้มีการคืนเงินหลังปิด");
    await expect(result).not.toContainText("ส่งเข้ารายการต้องสั่ง");
    await expect(result).not.toContainText("เช็กเอาท์");

    const review = card(page, "ตรวจทานโดยเจ้าของ");
    await expect(review).toContainText("ดูสรุปแล้วกดตรวจทาน — บันทึกว่าเจ้าของเห็นรายการที่ยังไม่ตรวจแล้ว");
    await expect(review).toContainText("มีโอนที่ยังไม่ตรวจ 1 รายการ — ตรวจทานได้ รายการนั้นยังคงสถานะ ยังไม่ตรวจ");
    await expect(reviewButton(page)).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC9-shift-summary-1280.png`, fullPage: true });
  });

  test("AC 9: a 0 count reads ไม่มีบิลค้าง; no unchecked transfer → no warning (7 ธ.ค.)", async ({ page }) => {
    await openSummary(page, IDS.d7);
    await expect(summaryHeading(page, "7 ธ.ค.")).toBeVisible();
    await expect(card(page, "ผลตอนปิดกะ")).toContainText("ไม่มีบิลค้าง");
    await expect(card(page, "ผลตอนปิดกะ")).not.toContainText("ยกไปกะถัดไป");
    await expect(card(page, "ตรวจทานโดยเจ้าของ")).not.toContainText("มีโอนที่ยังไม่ตรวจ");
  });

  test("AC 9: a count closed before the column (null) is not shown (6 ธ.ค.)", async ({ page }) => {
    await openSummary(page, IDS.d6);
    await expect(summaryHeading(page, "6 ธ.ค.")).toBeVisible();
    await expect(card(page, "ผลตอนปิดกะ")).not.toContainText("บิลค้าง");
    await expect(card(page, "ผลตอนปิดกะ")).toContainText("สรุปถูกล็อกแล้ว");
  });

  test("AC 10: review dialog lines, trimmed note, one POST on a double click, then ·3 and the Toast", async ({ page }) => {
    await openSummary(page, IDS.d9);
    await reviewButton(page).click();
    const dialog = reviewDialog(page);
    await expect(dialog.getByRole("heading", { name: "ตรวจทานกะ 9 ธ.ค.?" })).toBeVisible();
    await expect(dialog).toContainText("ยังไม่ตรวจ 1 รายการ (T9 ฿600.00) — ตรวจทานแล้วรายการนี้ยังคงสถานะ ยังไม่ตรวจ");
    const note = dialog.getByLabel("บันทึกของเจ้าของ (ไม่บังคับ)");
    await expect(note).toHaveAttribute("placeholder", "เช่น ถามแนนแล้ว สลิปจริง");
    await expect(dialog.getByRole("button", { name: "ยกเลิก", exact: true })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC10-shift-review-dialog-1280.png` });
    await note.fill("  ถามแนนแล้ว สลิปจริง  ");
    await dialog.getByRole("button", { name: "ตรวจทาน", exact: true }).dblclick();

    await expect(toast(page, "ตรวจทานกะ 9 ธ.ค. แล้ว")).toBeVisible();
    await expect(toast(page, "ตรวจทานกะ 9 ธ.ค. แล้ว")).toContainText("ล็อกแล้ว — ยังมี 1 รายการที่ยังไม่ตรวจ");
    const posts = await reviews(page, IDS.d9);
    expect(posts).toHaveLength(1);
    expect(posts[0]?.body).toEqual({ note: "ถามแนนแล้ว สลิปจริง" });

    await expect(reviewDialog(page)).toHaveCount(0);
    await expect(page.getByText("ตรวจทานแล้ว", { exact: true }).first()).toBeVisible();
    const review = card(page, "ตรวจทานโดยเจ้าของ");
    await expect(review).toContainText("ตรวจทานโดย เจ้าของร้าน · 10 ธ.ค. 09:20");
    await expect(review).toContainText("บันทึก: ถามแนนแล้ว สลิปจริง");
    await expect(review).toContainText("ล็อกแล้ว — ไม่มีปุ่มแก้ไข");
    await expect(reviewButton(page)).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC10-shift-reviewed-1280.png`, fullPage: true });
  });

  test("AC 10: an empty note sends no note key; no unchecked → no second Toast line (7 ธ.ค.)", async ({ page }) => {
    await openSummary(page, IDS.d7);
    await reviewButton(page).click();
    const dialog = reviewDialog(page);
    await expect(dialog.getByRole("heading", { name: "ตรวจทานกะ 7 ธ.ค.?" })).toBeVisible();
    await expect(dialog).not.toContainText("ยังไม่ตรวจ");
    await dialog.getByLabel("บันทึกของเจ้าของ (ไม่บังคับ)").fill("   ");
    await dialog.getByRole("button", { name: "ตรวจทาน", exact: true }).click();
    await expect(toast(page, "ตรวจทานกะ 7 ธ.ค. แล้ว")).toBeVisible();
    await expect(toast(page, "ตรวจทานกะ 7 ธ.ค. แล้ว")).not.toContainText("ยังมี");
    const posts = await reviews(page, IDS.d7);
    expect(posts).toHaveLength(1);
    expect(posts[0]?.body).toEqual({});
    await expect(card(page, "ตรวจทานโดยเจ้าของ")).not.toContainText("บันทึก:");
  });

  test("AC 10: a note over 500 shows the contract message and sends nothing", async ({ page }) => {
    await openSummary(page, IDS.d9);
    await reviewButton(page).click();
    const dialog = reviewDialog(page);
    await dialog.getByLabel("บันทึกของเจ้าของ (ไม่บังคับ)").fill("ก".repeat(501));
    await dialog.getByRole("button", { name: "ตรวจทาน", exact: true }).click();
    await expect(dialog.getByText("หมายเหตุยาวเกิน 500 ตัวอักษร")).toBeVisible();
    expect(await reviews(page, IDS.d9)).toHaveLength(0);
  });

  test("AC 10: a failed review — danger Toast, the dialog stays", async ({ page }) => {
    await openSummary(page, IDS.d9, ["reviewError"]);
    await reviewButton(page).click();
    await reviewDialog(page).getByRole("button", { name: "ตรวจทาน", exact: true }).click();
    await expect(toast(page, "ตรวจทานไม่สำเร็จ ลองอีกครั้ง")).toBeVisible();
    await expect(reviewDialog(page)).toBeVisible();
    await expect(page.getByText("รอตรวจทาน", { exact: true }).first()).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC10-shift-review-failed-1280.png` });
  });

  test("AC 10: 409 SHIFT_NOT_CLOSED — danger Toast", async ({ page }) => {
    await openSummary(page, IDS.d9, ["reviewNotClosed"]);
    await reviewButton(page).click();
    await reviewDialog(page).getByRole("button", { name: "ตรวจทาน", exact: true }).click();
    await expect(toast(page, "ยังไม่ปิดกะนี้ ตรวจทานไม่ได้")).toBeVisible();
  });

  test("AC 11: an already reviewed shift shows ·3 without the button (8 ธ.ค.)", async ({ page }) => {
    await openSummary(page, IDS.d8);
    await expect(summaryHeading(page, "8 ธ.ค.")).toBeVisible();
    await expect(page.getByText("ตรวจทานแล้ว", { exact: true }).first()).toBeVisible();
    const review = card(page, "ตรวจทานโดยเจ้าของ");
    await expect(review).toContainText("ตรวจทานโดย เจ้าของ · 9 ธ.ค. 09:14");
    await expect(review).toContainText("ล็อกแล้ว — ไม่มีปุ่มแก้ไข");
    await expect(reviewButton(page)).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC11-shift-summary-reviewed-1280.png` });
  });

  test("AC 11: 404 — ไม่พบกะ with a link back to the history, no retry", async ({ page }) => {
    await openSummary(page, IDS.d9, ["detailNotFound"]);
    const alert = page.getByRole("alert").filter({ hasText: "ไม่พบกะ" });
    await expect(alert).toBeVisible();
    await expect(page.getByRole("button", { name: "ลองอีกครั้ง" })).toHaveCount(0);
    const back = alert.getByRole("link", { name: /ประวัติกะ/ });
    await expect(back).toHaveAttribute("href", HISTORY);
    await page.screenshot({ path: `${PROOF}/AC11-shift-summary-notfound-1280.png` });
  });

  test("AC 11: 500 — โหลดสรุปกะไม่สำเร็จ with retry", async ({ page }) => {
    await openSummary(page, IDS.d9, ["detailError"]);
    const alert = page.getByRole("alert").filter({ hasText: "โหลดสรุปกะไม่สำเร็จ" });
    await expect(alert).toBeVisible();
    await expect(alert.getByRole("button", { name: "ลองอีกครั้ง" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC11-shift-summary-error-1280.png` });
  });

  test("AC 11: the open shift's id — info Alert with a link to POS กะ, no money, no review", async ({ page }) => {
    await openSummary(page, IDS.open);
    await expect(page.getByText("กะนี้ยังเปิดอยู่")).toBeVisible();
    await expect(page.getByRole("link", { name: "ไปที่หน้ากะ", exact: true })).toHaveAttribute("href", "/pos/shift");
    await expect(card(page, "เงินในกะ แยกตามช่องทาง")).toHaveCount(0);
    await expect(reviewButton(page)).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC11-shift-summary-open-1280.png` });
  });
});

test.describe("AC 12 — S③ links", () => {
  test("the no-shift page has a ดูประวัติกะ link to the history", async ({ page }) => {
    await asRole(page, "manager");
    await preset(page, ["state-none"]);
    await visit(page, "/pos/shift");
    await expect(page.getByRole("heading", { level: 1, name: "ยังไม่มีกะที่เปิดอยู่" })).toBeVisible();
    const link = page.getByRole("link", { name: "ดูประวัติกะ", exact: true });
    await expect(link).toHaveAttribute("href", HISTORY);
    await page.screenshot({ path: `${PROOF}/AC12-shift-none-history-link-1280.png` });
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${HISTORY}$`));
  });

  test("the closed-elsewhere alert reads สรุปอยู่ที่ รายงาน › ประวัติกะ with the link", async ({ page }) => {
    await asRole(page, "manager");
    await preset(page, ["state-open", "closeNoShift"]);
    await visit(page, "/pos/shift");
    await expect(page.getByRole("heading", { level: 1, name: "ปิดกะ · กะ 18:00" })).toBeVisible();
    const steps = page.getByRole("navigation", { name: "ขั้นตอนปิดกะ" });
    await steps.getByRole("button", { name: /^ขั้น 4 · / }).click();
    await page.getByRole("button", { name: "ปิดกะ", exact: true }).click();
    await page.getByRole("dialog", { name: "ปิดกะ" }).getByRole("button", { name: "ปิดกะ", exact: true }).click();
    await expect(page.getByText("กะนี้ถูกปิดแล้วจากอีกเครื่อง")).toBeVisible();
    await expect(page.getByText("ยอดด้านล่างเป็นยอดก่อนปิด · สรุปอยู่ที่ รายงาน › ประวัติกะ")).toBeVisible();
    const link = page.getByRole("link", { name: "รายงาน › ประวัติกะ", exact: true });
    await expect(link).toHaveAttribute("href", HISTORY);
    await page.screenshot({ path: `${PROOF}/AC12-shift-closed-elsewhere-link-1280.png` });
  });
});

test.describe("AC 13 — 390, 1024, 1280", () => {
  async function fits(page: Page, name: string, locator: Locator | null = null) {
    expect(await horizontalOverflow(page)).toBe(false);
    if (locator) expect(await locator.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: `${PROOF}/${name}.png` });
  }

  for (const size of [
    { width: 1280, height: 800 },
    { width: 1024, height: 768 },
    { width: 390, height: 844 },
  ]) {
    test(`${size.width}: history and summary fit with no horizontal scroll`, async ({ page }) => {
      await page.setViewportSize(size);
      await openHistory(page);
      await expect(rows(page)).toHaveCount(5);
      await fits(page, `AC13-shift-history-${size.width}`);
      await row(page, "9 ธ.ค.").getByRole("link").click();
      await expect(summaryHeading(page, "9 ธ.ค.")).toBeVisible();
      await fits(page, `AC13-shift-summary-${size.width}`);
    });
  }

  test("390: the review dialog is a bottom sheet", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openSummary(page, IDS.d9);
    await reviewButton(page).click();
    const sheet = reviewDialog(page);
    await expect(sheet).toBeVisible();
    await expect.poll(async () => Math.round(await sheet.evaluate((element) => element.getBoundingClientRect().bottom))).toBe(844);
    await page.screenshot({ path: `${PROOF}/AC13-shift-review-sheet-390.png` });
  });

  test("names truncate with the full text in a tooltip (closer and reviewer)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openHistory(page);
    await expect(row(page, "9 ธ.ค.").getByTitle("18:00 → 02:10 · ปิดโดย Beam")).toBeVisible();
    await openSummary(page, IDS.d8);
    await expect(card(page, "ตรวจทานโดยเจ้าของ").getByTitle(/ตรวจทานโดย เจ้าของ/)).toBeVisible();
  });
});
