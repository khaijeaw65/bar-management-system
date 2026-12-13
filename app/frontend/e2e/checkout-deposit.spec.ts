import { expect, test, type Locator, type Page, type Request } from "@playwright/test";

// BRIEF-137 §6 — checkout takes a booking's paid deposit off the bill (events W7, E⑦ on the mock floor's T3 visit).
// Control: sessionStorage "pos-mock-checkout" set before load; no key → no deposit (every earlier spec unchanged).

interface CheckoutControl {
  deposit: "600.00" | "1240.00" | "1360.00";
  staleDeposit?: true;
  billChanged?: true;
}

interface CustomerWindow {
  __customerMock: { needsCashier: () => void };
}

const DEPOSIT_ID = "e7000000-0000-4000-8000-000000000001";
const MINUS = "−";

async function preset(page: Page, control: CheckoutControl) {
  await page.addInitScript(
    ([key, value]) => sessionStorage.setItem(key, value),
    ["pos-mock-checkout", JSON.stringify(control)] as const,
  );
}

const drawerOf = (page: Page) => page.getByRole("complementary", { name: "โต๊ะ T3" });

/** `/pos/tables` → T3 → drawer → ชำระเงิน, as `payment.spec.ts` opens it. */
async function openCheckout(page: Page, control?: CheckoutControl): Promise<Locator> {
  if (control) await preset(page, control);
  await page.goto("/pos/tables");
  await page.getByRole("button", { name: /T3/ }).click();
  await drawerOf(page).getByRole("button", { name: "ชำระเงิน", exact: true }).click();
  const checkout = page.getByRole("dialog").last();
  await expect(checkout.getByRole("term").first()).toBeVisible();
  return checkout;
}

const isCreate = (request: Request) =>
  request.method() === "POST" && /\/visits\/[^/]+\/payments$/.test(new URL(request.url()).pathname);

function countCreates(page: Page): () => number {
  let count = 0;
  page.on("request", (request) => {
    if (isCreate(request)) count += 1;
  });
  return () => count;
}

const term = (scope: Locator, label: string) => scope.getByRole("term").filter({ hasText: new RegExp(`^${label}$`) });
const valueOf = (scope: Locator, label: string) => term(scope, label).locator("xpath=following-sibling::*[1]");

async function expectRow(scope: Locator, label: string, value: string) {
  await expect(term(scope, label)).toHaveCount(1);
  await expect(valueOf(scope, label)).toHaveText(value);
}

const toast = (page: Page, title: string) => page.getByRole("alertdialog", { name: title, exact: true });
const alertWith = (scope: Locator, title: string) => scope.getByRole("alert").filter({ hasText: title });
const methodCards = (scope: Locator) => scope.getByRole("radiogroup", { name: "วิธีชำระ" });
const refundMethod = (scope: Locator) => scope.getByRole("radiogroup", { name: "วิธีคืนเงิน" });
const refundNote = (scope: Locator) => scope.getByRole("textbox", { name: "หมายเหตุการคืน (ต้องใส่)" });
// HeroUI radios hide the input (React Aria): press the visible label, then assert the radio's state.
const pick = (group: Locator, label: string) => group.getByText(label, { exact: true }).click();
const closeWithRefund = (scope: Locator) => scope.getByRole("button", { name: "ปิดบิล + บันทึกการคืน", exact: true });

test("AC 1: no deposit → today's summary, no หักมัดจำ", async ({ page }) => {
  const checkout = await openCheckout(page);
  await expectRow(checkout, "โต๊ะ", "T3");
  await expectRow(checkout, "รายการ", "3");
  await expectRow(checkout, "ยอดรวม", "฿1,240.00");
  await expectRow(checkout, "ชำระแล้ว", "฿0.00");
  await expectRow(checkout, "คงเหลือ", "฿1,240.00");
  await expect(term(checkout, "หักมัดจำ")).toHaveCount(0);
  await expect(methodCards(checkout)).toBeVisible();
  await expect(checkout.getByRole("button", { name: "สร้าง QR", exact: true })).toBeVisible();
});

test.describe("deposit ฿600.00 (less than what is left)", () => {
  test("AC 2: deposit rows, the rest to pay, no refund panel", async ({ page }) => {
    const checkout = await openCheckout(page, { deposit: "600.00" });
    await expect(checkout.getByText("มัดจำหักจากบิลนี้", { exact: true })).toBeVisible();
    await expectRow(checkout, "คงเหลือ", "฿1,240.00");
    await expectRow(checkout, "หักมัดจำ", `${MINUS}฿600.00`);
    await expectRow(checkout, "ชำระเพิ่ม", "฿640.00");
    await expect(valueOf(checkout, "ชำระเพิ่ม")).toHaveClass(/text-text-accent/);
    await expect(checkout.getByText("ชำระส่วนที่เหลือด้วย", { exact: true })).toBeVisible();
    await expect(methodCards(checkout)).toBeVisible();
    await expect(checkout.getByText(/คืนเงินส่วนที่เหลือ/)).toHaveCount(0);
    await expect(refundMethod(checkout)).toHaveCount(0);
  });

  test("AC 3: QR for the rest, resume on reopen, manual confirm", async ({ page }) => {
    let checkout = await openCheckout(page, { deposit: "600.00" });
    const created = page.waitForRequest(isCreate);
    await checkout.getByRole("button", { name: "สร้าง QR", exact: true }).click();
    const request = await created;
    expect(request.postDataJSON()).toEqual({ method: "promptpay", mode: "merge", reservationPaymentId: DEPOSIT_ID });
    expect(request.headers()["idempotency-key"]).toMatch(/[0-9a-f-]{36}/);
    await expect(checkout.getByText(/หมดเวลาใน/)).toBeVisible();
    await expect(checkout.getByText("฿640.00", { exact: true })).toBeVisible();
    await expect(checkout.getByText("฿600.00", { exact: true })).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await drawerOf(page).getByRole("button", { name: "ชำระเงิน", exact: true }).click();
    checkout = page.getByRole("dialog").last();
    await expect(checkout.getByText(/หมดเวลาใน/)).toBeVisible();
    await expect(checkout.getByText("฿640.00", { exact: true })).toBeVisible();

    await checkout.getByRole("button", { name: "ยืนยันด้วยตนเอง" }).click();
    await checkout.getByRole("button", { name: /เหตุผล|เลือก/ }).click();
    await page.getByRole("option", { name: "ลูกค้าโอนเข้าบัญชีร้านโดยตรง" }).click();
    await checkout.getByRole("button", { name: "ยืนยันว่าชำระแล้ว" }).click();
    await expect(checkout.getByText("ชำระแล้ว ฿640.00", { exact: true })).toBeVisible();
    await checkout.getByRole("button", { name: "ไปที่สรุป" }).click();
    await expect(drawerOf(page).getByText("ชำระครบแล้ว")).toBeVisible();
  });

  test("AC 4: cash against the rest — short, then change", async ({ page }) => {
    const checkout = await openCheckout(page, { deposit: "600.00" });
    await pick(methodCards(checkout), "เงินสด");
    await expect(methodCards(checkout).getByRole("radio", { name: "เงินสด", exact: true })).toBeChecked();
    const received = checkout.getByRole("textbox", { name: "รับเงินมา (ไม่บังคับ)" });
    const take = checkout.getByRole("button", { name: "รับเงินสด", exact: true });
    await received.fill("600");
    await expect(take).toBeDisabled();
    await received.fill("700");
    await expect(checkout.getByText("เงินทอน ฿60.00", { exact: true })).toBeVisible();
    await expect(take).toBeEnabled();

    const created = page.waitForRequest(isCreate);
    await take.click();
    expect((await created).postDataJSON()).toEqual({ method: "cash", mode: "merge", reservationPaymentId: DEPOSIT_ID });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(drawerOf(page).getByText("ชำระครบแล้ว")).toBeVisible();
  });

  test("AC 8: stale deposit → Alert, bill reloaded without the deposit", async ({ page }) => {
    const checkout = await openCheckout(page, { deposit: "600.00", staleDeposit: true });
    await expectRow(checkout, "หักมัดจำ", `${MINUS}฿600.00`);
    await checkout.getByRole("button", { name: "สร้าง QR", exact: true }).click();

    const notice = alertWith(checkout, "มัดจำนี้หักไปแล้ว");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("โหลดบิลใหม่แล้ว — ตรวจยอดก่อนชำระอีกครั้ง");
    await expectRow(checkout, "ชำระแล้ว", "฿600.00");
    await expectRow(checkout, "คงเหลือ", "฿640.00");
    await expect(term(checkout, "หักมัดจำ")).toHaveCount(0);
    await expect(methodCards(checkout)).toBeVisible();
    await expect(checkout.getByRole("button", { name: "สร้าง QR", exact: true })).toBeVisible();
  });
});

test.describe("deposit at or above what is left", () => {
  test("AC 5: deposit ฿1,360.00 → refund panel", async ({ page }) => {
    const checkout = await openCheckout(page, { deposit: "1360.00" });
    await expect(checkout.getByText("บิลต่ำกว่ามัดจำ → คืนส่วนที่เหลือ", { exact: true })).toBeVisible();
    await expectRow(checkout, "หักมัดจำ", `${MINUS}฿1,360.00`);
    await expectRow(checkout, "คืนลูกค้า", "฿120.00");
    await expect(valueOf(checkout, "คืนลูกค้า")).toHaveClass(/text-text-accent/);
    await expect(methodCards(checkout)).toHaveCount(0);
    await expect(checkout.getByText("คืนเงินส่วนที่เหลือ ฿120.00", { exact: true })).toBeVisible();
    await expect(refundMethod(checkout).getByRole("radio", { name: "โอนคืน", exact: true })).toBeChecked();
    await expect(refundMethod(checkout).getByRole("radio", { name: "คืนเงินสด", exact: true })).not.toBeChecked();
    await expect(refundNote(checkout)).toBeVisible();
    await expect(checkout.getByText("แคชเชียร์บันทึกได้ · เลือกวิธีและใส่หมายเหตุก่อนปิดบิล", { exact: true })).toBeVisible();
    await expect(checkout.getByRole("button", { name: "ยกเลิก", exact: true })).toBeVisible();
    await expect(closeWithRefund(checkout)).toBeVisible();
  });

  test("AC 6: empty note is refused inline; the refund closes the bill", async ({ page }) => {
    const creates = countCreates(page);
    const checkout = await openCheckout(page, { deposit: "1360.00" });
    await closeWithRefund(checkout).click();
    await expect(checkout.getByText("ระบุวิธีคืนเงินและหมายเหตุ", { exact: true })).toBeVisible();
    expect(creates()).toBe(0);

    await refundNote(checkout).fill("โอนคืน KBank x1234");
    const created = page.waitForRequest(isCreate);
    await closeWithRefund(checkout).click();
    expect((await created).postDataJSON()).toEqual({
      method: "cash",
      mode: "merge",
      reservationPaymentId: DEPOSIT_ID,
      refund: { method: "transfer", note: "โอนคืน KBank x1234", amount: "120.00" },
    });
    await expect(toast(page, "ปิดบิลแล้ว · คืนลูกค้า ฿120.00")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(drawerOf(page).getByText("ชำระครบแล้ว")).toBeVisible();
    expect(creates()).toBe(1);
  });

  test("AC 7: deposit equal to the bill → ปิดบิล (หักมัดจำ)", async ({ page }) => {
    const checkout = await openCheckout(page, { deposit: "1240.00" });
    await expectRow(checkout, "หักมัดจำ", `${MINUS}฿1,240.00`);
    await expectRow(checkout, "ชำระเพิ่ม", "฿0.00");
    await expect(methodCards(checkout)).toHaveCount(0);
    await expect(refundMethod(checkout)).toHaveCount(0);

    const created = page.waitForRequest(isCreate);
    await checkout.getByRole("button", { name: "ปิดบิล (หักมัดจำ)", exact: true }).click();
    expect((await created).postDataJSON()).toEqual({ method: "cash", mode: "merge", reservationPaymentId: DEPOSIT_ID });
    await expect(toast(page, "ปิดบิลแล้ว · หักมัดจำ ฿1,240.00")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("AC 9: bill changed → Alert, new change, fields kept, second press with a new key", async ({ page }) => {
    const checkout = await openCheckout(page, { deposit: "1360.00", billChanged: true });
    await refundNote(checkout).fill("คืนเงินสดแล้ว");
    await pick(refundMethod(checkout), "คืนเงินสด");
    const first = page.waitForRequest(isCreate);
    await closeWithRefund(checkout).click();
    const firstRequest = await first;

    const notice = alertWith(checkout, "ยอดเปลี่ยนแล้ว — โหลดบิลใหม่");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("ตรวจยอดคืนใหม่แล้วกดปิดบิลอีกครั้ง");
    await expectRow(checkout, "คืนลูกค้า", "฿100.00");
    await expect(checkout.getByText("คืนเงินส่วนที่เหลือ ฿100.00", { exact: true })).toBeVisible();
    await expect(refundMethod(checkout).getByRole("radio", { name: "คืนเงินสด", exact: true })).toBeChecked();
    await expect(refundNote(checkout)).toHaveValue("คืนเงินสดแล้ว");

    const second = page.waitForRequest(isCreate);
    await closeWithRefund(checkout).click();
    const secondRequest = await second;
    expect(secondRequest.postDataJSON()).toEqual({
      method: "cash",
      mode: "merge",
      reservationPaymentId: DEPOSIT_ID,
      refund: { method: "cash", note: "คืนเงินสดแล้ว", amount: "100.00" },
    });
    expect(secondRequest.headers()["idempotency-key"]).not.toBe(firstRequest.headers()["idempotency-key"]);
    await expect(toast(page, "ปิดบิลแล้ว · คืนลูกค้า ฿100.00")).toBeVisible();
  });
});

test.describe("guest phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("AC 10: DEPOSIT_NEEDS_CASHIER → call staff instead of the QR", async ({ page }) => {
    await page.goto("/scan/qr-t3");
    await page.getByRole("button", { name: "ดูเมนู" }).click();
    await page.getByRole("button", { name: "เพิ่ม ช้างดราฟต์" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /เพิ่มลงตะกร้า/ }).click();
    await page.getByRole("button", { name: "ดูตะกร้า" }).click();
    await page.getByRole("button", { name: "สั่งเลย" }).click();
    await expect(page).toHaveURL(/\/customer\/tab$/);
    await page.getByRole("button", { name: "ชำระเงิน" }).click();
    await expect(page).toHaveURL(/\/customer\/pay$/);
    await page.evaluate(() => (window as unknown as CustomerWindow).__customerMock.needsCashier());

    const main = page.getByRole("main");
    await main.getByRole("button", { name: "สร้าง QR พร้อมเพย์" }).click();
    await expect(alertWith(main, "มีมัดจำ — เรียกพนักงานเพื่อชำระ")).toBeVisible();
    await expect(main.getByText("สร้าง QR ไม่สำเร็จ ลองอีกครั้ง")).toHaveCount(0);
    await expect(main.getByRole("button", { name: "สร้าง QR พร้อมเพย์" })).toHaveCount(0);
    await expect(main.getByRole("button", { name: "จ่ายเงินสด" })).toHaveCount(0);

    await main.getByRole("button", { name: "เรียกพนักงานมาชำระ", exact: true }).click();
    await expect(page.getByRole("dialog").getByText("เรียกพนักงาน", { exact: true })).toBeVisible();
  });
});

for (const size of [
  { width: 390, height: 844 },
  { width: 1024, height: 768 },
]) {
  test(`AC 11: refund checkout fits ${size.width} px`, async ({ page }) => {
    await page.setViewportSize(size);
    const checkout = await openCheckout(page, { deposit: "1360.00" });
    await expect(checkout.getByText("คืนเงินส่วนที่เหลือ ฿120.00", { exact: true })).toBeVisible();
    // Brief §6 Rev 4: the dialog's own box, not the document — the POS top bar sets the document width at 390 (DEFECT-023, FE-52).
    const box = await checkout.boundingBox();
    if (!box) throw new Error("the checkout dialog has no box");
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    expect(await checkout.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    await closeWithRefund(checkout).scrollIntoViewIfNeeded();
    await expect(closeWithRefund(checkout)).toBeInViewport();
  });
}
