import { expect, test, type Page } from "@playwright/test";

// BRIEF-108 AC 6–9, 11 — the blind count sheet, variance and confirm on the MSW mocks (P-10). Mock state lives in the
// page (the count also in sessionStorage, so a reload reads it back as the server would).
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
}

type Control =
  | { kind: "countMode"; mode: "none" | "draft" | "submitted" | "delay" | "error" }
  | { kind: "failSubmitOnce"; value: "network" }
  | { kind: "submitRefuse" }
  | { kind: "failConfirmOnce"; value: "network" }
  | { kind: "writeDelay"; ms: number };

const IDS = {
  jameson: "a0000000-0000-4000-8000-000000000001",
  gin: "a0000000-0000-4000-8000-000000000002",
  syrup: "a0000000-0000-4000-8000-000000000003",
  wings: "a0000000-0000-4000-8000-000000000005",
};
const PROOF = "../../.field-kit/proof";
const BANNER = "นับแบบไม่เห็นยอดในระบบ — นับของจริงแล้วกรอก ยอดในระบบจะขึ้นหลังกด ส่งยอดนับ";

async function expectStockMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { stock?: unknown } }).__posMock?.stock))
    .toBe("object");
}

async function control(page: Page, value: Control) {
  await expectStockMock(page);
  await page.evaluate(
    (arg) => (window as unknown as { __posMock: { stock: { control: (v: unknown) => void } } }).__posMock.stock.control(arg),
    value,
  );
}

/** Count writes in arrival order: "PUT current", "POST submit", "POST confirm". */
async function countWrites(page: Page): Promise<Array<{ step: string; body: WriteEntry["body"] }>> {
  await expectStockMock(page);
  const all = await page.evaluate(() =>
    (window as unknown as { __posMock: { stock: { writes: () => WriteEntry[] } } }).__posMock.stock.writes(),
  );
  return all.flatMap((entry) => {
    const path = new URL(entry.url).pathname;
    if (!path.includes("/api/inventory/counts/")) return [];
    return [{ step: `${entry.method} ${path.split("/").pop() ?? ""}`, body: entry.body }];
  });
}

const tabs = (page: Page) => page.getByRole("tablist", { name: "สต็อก" });
const subTabs = (page: Page) => page.getByRole("tablist", { name: "นับสต็อก / ของหาย" });
const sheet = (page: Page) => page.getByRole("table", { name: "นับสต็อก" });
const variance = (page: Page) => page.getByRole("table", { name: "ผลต่าง" });
const varianceRow = (page: Page, name: string) =>
  variance(page).getByRole("row").filter({ has: page.getByRole("rowheader", { name, exact: true }) });
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const toast = (page: Page, title: string) => page.getByRole("alertdialog", { name: title, exact: true });
const primary = (page: Page) => page.getByRole("button", { name: "ส่งยอดนับ" });
const saveDraft = (page: Page) => page.getByRole("button", { name: "บันทึกร่าง" });

/** /pos/stock → controls → นับสต็อก / ของหาย → นับสต็อก. */
async function countWith(page: Page, controls: Control[] = []) {
  await page.goto("/pos/stock");
  await expect(tabs(page)).toBeVisible();
  for (const value of controls) await control(page, value);
  await tabs(page).getByRole("tab", { name: page.viewportSize()?.width === 390 ? "นับ / ของหาย" : "นับสต็อก / ของหาย" }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/loss/);
  await subTabs(page).getByRole("tab", { name: "นับสต็อก", exact: true }).click();
  await expect(page).toHaveURL(/\/pos\/stock\/count$/);
}

/** AC 8 values: Gin 0 ขวด + 100 ml · Jameson 1 ขวด + 400 ml · Syrup 450 ml · ปีกไก่ blank. */
async function typeThree(page: Page) {
  await field(page, "Gin นับได้").fill("0");
  await field(page, "Gin เศษ").fill("100");
  await field(page, "Jameson นับได้").fill("1");
  await field(page, "Jameson เศษ").fill("400");
  await field(page, "Syrup นับได้").fill("450");
}

async function expectVariance(page: Page) {
  await expect(page.getByText("ส่งแล้ว 3 รายการ")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: /^ยอดในระบบ ณ เวลาส่ง \d{2}:\d{2}/ })).toContainText(
    "ยืนยันแล้วระบบปรับคงเหลือให้ตรงกับที่นับ · ส่วนต่างที่ขาดนับรวมใน ของหาย (นับขาด)",
  );
  await expect(variance(page).getByRole("rowheader")).toHaveText(["Gin", "Jameson", "Syrup", /^รวม 2 รายการที่ต่าง/]);
  await expect(varianceRow(page, "Gin").getByRole("cell")).toHaveText(["0 ขวด + 100 ml", "0 ขวด", "+100 ml", "+฿100.00"]);
  await expect(varianceRow(page, "Jameson").getByRole("cell")).toHaveText(["1 ขวด + 400 ml", "1 ขวด + 420 ml", "−20 ml · −2%", "−฿30.00"]);
  await expect(varianceRow(page, "Syrup").getByRole("cell")).toHaveText(["450 ml", "450 ml", "ตรง", "—"]);
  await expect(variance(page).getByRole("row").last()).toContainText("+฿70.00");
  await expect(page.getByText("ยืนยัน = บันทึกการนับ 1 รายการต่อสินค้า (แก้ภายหลังด้วย ปรับยอด)")).toBeVisible();
  await expect(page.getByRole("button", { name: "ยืนยันปรับยอด 2 รายการ" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "แก้ยอดนับ" })).toHaveCount(0);
}

test("AC 6: no current count — every countable item, blind banner, actions off until a value is typed", async ({ page }) => {
  await countWith(page);
  await expect(page.getByRole("heading", { name: /^นับสต็อก · รอบ / })).toBeVisible();
  await expect(page.getByText("กรอกแล้ว 0 / 4")).toBeVisible();
  await expect(page.getByText("เริ่มรอบใหม่")).toBeVisible();
  await expect(page.getByText(BANNER)).toBeVisible();
  await expect(sheet(page).getByRole("rowheader")).toHaveText([/^Gin/, /^Jameson/, /^Syrup/, /^ปีกไก่/]);
  await expect(sheet(page)).not.toContainText("มะนาว");
  await expect(sheet(page)).not.toContainText("Bulleit");
  await expect(sheet(page).getByRole("row").filter({ hasText: "Gin" })).toContainText("A · นับแม่น");
  await expect(sheet(page).getByRole("row").filter({ hasText: "Gin" })).toContainText("ขวด 700 ml");
  await expect(sheet(page).getByRole("row").filter({ hasText: "Syrup" })).toContainText("B · คร่าว ๆ");
  await expect(field(page, "Syrup นับได้")).toBeVisible();
  await expect(field(page, "Syrup เศษ")).toHaveCount(0);
  await expect(field(page, "ปีกไก่ นับได้")).toBeVisible();
  await expect(page.getByText("ยังไม่เห็นยอดในระบบจนกว่าจะส่ง")).toBeVisible();
  await expect(primary(page)).toBeDisabled();
  await expect(saveDraft(page)).toBeDisabled();
  await page.screenshot({ path: `${PROOF}/AC6-count-empty.png` });

  await field(page, "Syrup นับได้").fill("450");
  await expect(primary(page)).toBeEnabled();
  await expect(page.getByText("กรอกแล้ว 1 / 4")).toBeVisible();
});

test("AC 6: a draft fills the sheet; บันทึกร่าง sends one PUT with every row", async ({ page }) => {
  await countWith(page, [{ kind: "countMode", mode: "draft" }]);
  await expect(field(page, "Jameson นับได้")).toHaveValue("1");
  await expect(field(page, "Jameson เศษ")).toHaveValue("200");
  await expect(page.getByText("กรอกแล้ว 1 / 4")).toBeVisible();
  await expect(page.getByText("ร่างของ Beam · ทำต่อภายหลังได้")).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC6-count-draft.png` });

  await saveDraft(page).click();
  await expect(toast(page, "บันทึกร่างแล้ว")).toBeVisible();
  await expect(page.getByText(/^บันทึกร่างแล้ว \d{2}:\d{2} · ทำต่อภายหลังได้$/)).toBeVisible();
  const writes = await countWrites(page);
  expect(writes).toEqual([
    {
      step: "PUT current",
      body: {
        lines: [
          { inventoryItemId: IDS.gin, countedQty: null },
          { inventoryItemId: IDS.jameson, countedQty: "900" },
          { inventoryItemId: IDS.syrup, countedQty: null },
          { inventoryItemId: IDS.wings, countedQty: null },
        ],
      },
    },
  ]);
});

test("AC 6: loading skeleton and error + retry", async ({ page }) => {
  await countWith(page, [{ kind: "countMode", mode: "delay" }]);
  await expect(page.locator('[aria-busy="true"]')).toBeVisible();
  await expect(subTabs(page)).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC6-count-loading.png` });
  await expect(sheet(page)).toBeVisible();

  await countWith(page, [{ kind: "countMode", mode: "error" }]);
  const alert = page.getByRole("alert").filter({ hasText: "โหลดการนับไม่สำเร็จ" });
  await expect(alert).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC6-count-error.png` });
  await control(page, { kind: "countMode", mode: "none" });
  await alert.getByRole("button", { name: "ลองอีกครั้ง" }).click();
  await expect(sheet(page)).toBeVisible();
});

test("AC 7: field errors and the danger Alert block the submit (P-7)", async ({ page }) => {
  await countWith(page);
  await field(page, "Jameson เศษ").fill("800");
  await expect(page.getByText("น้อยกว่า 700 ml", { exact: true })).toBeVisible();
  await primary(page).click();
  const alert = page.getByRole("alert").filter({ hasText: "แก้ 1 จุดก่อนส่ง · ยังไม่ได้นับ 3 รายการ" });
  await expect(alert).toContainText("เศษ Jameson ต้องน้อยกว่า 700 ml · รายการที่ไม่กรอก = ข้าม ไม่ปรับยอดรายการนั้น");

  await field(page, "Gin นับได้").fill("abc");
  await expect(page.getByText("กรอกเป็นตัวเลข", { exact: true })).toBeVisible();
  await primary(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "แก้ 2 จุดก่อนส่ง · ยังไม่ได้นับ 2 รายการ" })).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC7-count-invalid.png` });
  expect(await countWrites(page)).toEqual([]);
});

test("AC 8: ส่งยอดนับ sends PUT then submit and shows the variance; a reload shows it again", async ({ page }) => {
  await countWith(page);
  await typeThree(page);
  await expect(page.getByText("กรอกแล้ว 3 / 4")).toBeVisible();
  await primary(page).click();

  await expectVariance(page);
  const writes = await countWrites(page);
  expect(writes.map((entry) => entry.step)).toEqual(["PUT current", "POST submit"]);
  expect(writes[0]?.body).toEqual({
    lines: [
      { inventoryItemId: IDS.gin, countedQty: "100" },
      { inventoryItemId: IDS.jameson, countedQty: "1100" },
      { inventoryItemId: IDS.syrup, countedQty: "450" },
      { inventoryItemId: IDS.wings, countedQty: null },
    ],
  });
  await page.screenshot({ path: `${PROOF}/AC8-count-variance.png` });

  await page.reload();
  await expectVariance(page);
});

test("AC 8: a refused submit shows the server message; a network failure toasts; the sheet is kept", async ({ page }) => {
  await countWith(page, [{ kind: "submitRefuse" }]);
  await typeThree(page);
  await primary(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "รายการนี้นับไม่ได้" })).toBeVisible();
  await expect(field(page, "Jameson เศษ")).toHaveValue("400");
  await page.screenshot({ path: `${PROOF}/AC8-count-refused.png` });

  await control(page, { kind: "failSubmitOnce", value: "network" });
  await primary(page).click();
  await expect(toast(page, "ส่งยอดนับไม่สำเร็จ")).toContainText("ยังไม่ได้ส่ง — กดอีกครั้ง");
  await expect(field(page, "Jameson เศษ")).toHaveValue("400");
  await expect(variance(page)).toHaveCount(0);
});

test("AC 9: ยืนยันปรับยอด locks, confirms once, toasts and lands on ประวัติ", async ({ page }) => {
  await countWith(page);
  await typeThree(page);
  await primary(page).click();
  await expectVariance(page);

  await control(page, { kind: "writeDelay", ms: 1500 });
  await page.getByRole("button", { name: "ยืนยันปรับยอด 2 รายการ" }).click();
  await expect(page.getByRole("button", { name: "กำลังปรับยอด…" })).toBeDisabled();
  await page.screenshot({ path: `${PROOF}/AC9-count-confirming.png` });
  await expect(toast(page, "ปรับยอดตามนับแล้ว")).toContainText("2 รายการ · +฿70.00 · นับขาดรวมใน ของหาย");
  await expect(page).toHaveURL(/\/pos\/stock\/history$/);
  const steps = (await countWrites(page)).map((entry) => entry.step);
  expect(steps).toEqual(["PUT current", "POST submit", "POST confirm"]);
  await page.screenshot({ path: `${PROOF}/AC9-count-confirmed.png` });
});

test("AC 9: a network failure on confirm toasts and keeps the variance", async ({ page }) => {
  await countWith(page, [{ kind: "failConfirmOnce", value: "network" }]);
  await typeThree(page);
  await primary(page).click();
  await expectVariance(page);
  await page.getByRole("button", { name: "ยืนยันปรับยอด 2 รายการ" }).click();
  await expect(toast(page, "ปรับยอดไม่สำเร็จ")).toContainText("ยังไม่ได้ปรับยอด — กดอีกครั้ง");
  await expect(page).toHaveURL(/\/pos\/stock\/count$/);
  await expect(variance(page)).toBeVisible();
});

test("AC 11: 390 — the count draft and the variance as cards", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await countWith(page, [{ kind: "countMode", mode: "draft" }]);
  await expect(sheet(page)).toHaveCount(0);
  const cards = page.getByRole("list", { name: "นับสต็อก" }).getByRole("listitem");
  await expect(cards).toHaveCount(4);
  await expect(cards.nth(1)).toContainText("Jameson");
  await expect(field(page, "Jameson นับได้")).toHaveValue("1");
  await expect(field(page, "Jameson เศษ")).toHaveValue("200");
  await page.screenshot({ path: `${PROOF}/AC11-count-draft-390.png`, fullPage: true });

  await countWith(page, [{ kind: "countMode", mode: "submitted" }]);
  await expect(variance(page)).toHaveCount(0);
  const lines = page.getByRole("list", { name: "ผลต่าง" }).getByRole("listitem");
  await expect(lines).toHaveCount(4);
  await expect(lines.nth(1)).toContainText("Jameson");
  await expect(lines.nth(1)).toContainText("−20 ml · −2%");
  await expect(lines.nth(1)).toContainText("นับ 1 ขวด + 400 ml · ระบบ 1 ขวด + 420 ml · −฿30.00");
  await expect(lines.nth(3)).toContainText("รวม 2 รายการที่ต่าง");
  await expect(lines.nth(3)).toContainText("+฿70.00");
  await page.screenshot({ path: `${PROOF}/AC11-count-variance-390.png`, fullPage: true });
});
