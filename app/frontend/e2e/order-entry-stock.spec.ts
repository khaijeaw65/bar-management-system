import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 1024, height: 768 }, reducedMotion: "reduce" });

const PROOF = "../../.field-kit/proof";
const SINGHA_ID = "11111111-1111-4111-8111-111111111111";

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
}

type StockControl =
  | { kind: "stockMode"; mode: "single" | "noContainer" | "multi" | "partial" | null }
  | { kind: "overrideFail"; fail: "network" | "badQty" | "secondBlocker" | "forbidden" | "missing" | null }
  | { kind: "overrideResult"; result: "alreadyOpen" | "closed" | null }
  | { kind: "overrideDelay"; ms: number };

async function waitForHandles(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          typeof (window as unknown as { __posMock?: { stock?: unknown } }).__posMock?.stock === "object" &&
          typeof (window as unknown as { __staffSocket?: { status?: unknown } }).__staffSocket?.status === "function",
      ),
    )
    .toBe(true);
}

async function control(page: Page, value: StockControl) {
  await page.evaluate(
    (arg) => (window as unknown as { __posMock: { stock: { control: (v: unknown) => void } } }).__posMock.stock.control(arg),
    value,
  );
}

async function setSocketStatus(page: Page, connected: boolean) {
  await page.evaluate(
    (flag) => (window as unknown as { __staffSocket: { status: (v: boolean) => void } }).__staffSocket.status(flag),
    connected,
  );
}

async function overrideWrites(page: Page): Promise<WriteEntry[]> {
  const all = await page.evaluate(() =>
    (window as unknown as { __posMock: { stock: { writes: () => WriteEntry[] } } }).__posMock.stock.writes(),
  );
  return all.filter((entry) => entry.method === "POST" && new URL(entry.url).pathname === "/api/inventory/overrides");
}

async function openOrderScreen(page: Page, controls: StockControl[] = [], role = "staff") {
  await page.addInitScript((r) => sessionStorage.setItem("pos-mock-role", r), role);
  await page.goto("/pos/tables");
  await waitForHandles(page);
  await setSocketStatus(page, true);
  for (const item of controls) await control(page, item);
  await page.getByRole("button", { name: /T3/ }).click();
  await page.getByRole("complementary", { name: "โต๊ะ T3" }).getByRole("button", { name: "สั่งแทนลูกค้า" }).click();
  await expect(page).toHaveURL(/\/pos\/tables\/[^/]+\/order$/);
  await expect(page.getByRole("heading", { name: "ตะกร้า" })).toBeVisible();
}

const modal = (page: Page) => page.getByRole("dialog", { name: /^ยังมีของ — / });
const toast = (page: Page, title: string) => page.getByRole("alertdialog", { name: title, exact: true });

test("AC 4: stock tile shows หมด + ยังมีของ for permitted staff, hidden without permission, disabled when disconnected, absent on manual sold_out", async ({
  page,
}) => {
  await openOrderScreen(page, [{ kind: "stockMode", mode: "single" }], "staff");

  await expect(page.getByRole("button", { name: "สิงห์ หมด" })).toBeDisabled();
  const singhaClaim = page.getByRole("button", { name: "ยังมีของ — สิงห์" });
  await expect(singhaClaim).toBeEnabled();
  await expect(page.getByRole("button", { name: "วิสกี้ซาวร์ หมด" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "ยังมีของ — วิสกี้ซาวร์" })).toHaveCount(0);
  await page.screenshot({ path: `${PROOF}/AC4-pos-stock-tiles.png` });

  // Disconnected disables the button
  await setSocketStatus(page, false);
  await expect(singhaClaim).toBeDisabled({ timeout: 6_000 });
  await page.screenshot({ path: `${PROOF}/AC4-pos-disconnected.png` });
});

test("AC 4: role without menu:toggle_availability sees plain หมด tile without ยังมีของ", async ({ page }) => {
  await openOrderScreen(page, [{ kind: "stockMode", mode: "single" }], "no_toggle");
  await expect(page.getByRole("button", { name: "สิงห์ หมด" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "ยังมีของ — สิงห์" })).toHaveCount(0);
});

test("AC 5: modal renders container stepper, base-unit typing, and 2+ blockers without field", async ({ page }) => {
  // Single blocker with container (Jameson, ขวด 700 ml)
  await openOrderScreen(page, [{ kind: "stockMode", mode: "single" }]);
  await page.getByRole("button", { name: "ยังมีของ — สิงห์" }).click();
  const dlg = modal(page);
  await expect(dlg).toBeVisible();
  await expect(dlg).toContainText("ยังมีของ — สิงห์");
  await expect(dlg).toContainText("ระบบนับ Jameson = 0 ขวด");
  await expect(dlg.getByLabel("เหลือประมาณ (ไม่ใส่ก็ได้)")).toBeVisible();
  await expect(dlg).toContainText("1 ขวด = 700 ml");
  await expect(dlg.getByRole("button", { name: "เพิ่ม 1 ขวด" })).toBeVisible();
  await expect(dlg.getByRole("button", { name: "ลด 1 ขวด" })).toBeDisabled();
  await expect(dlg).toContainText("ขายได้จนกว่าจะรับของหรือนับสต็อก · ระบบตรวจตอนเปิดขวดใหม่");
  await page.screenshot({ path: `${PROOF}/AC5-pos-modal-container.png` });
  await dlg.getByRole("button", { name: "ยกเลิก" }).click();
  await expect(dlg).toBeHidden();

  // Single blocker without container (Syrup, ml)
  await openOrderScreen(page, [{ kind: "stockMode", mode: "noContainer" }]);
  await page.getByRole("button", { name: "ยังมีของ — สิงห์" }).click();
  await expect(dlg).toContainText("ระบบนับ Syrup = 0 ml");
  await expect(dlg.getByLabel("เหลือประมาณ (ไม่ใส่ก็ได้)")).toBeVisible();
  await expect(dlg).toContainText("พิมพ์เป็น ml · ไม่มีขนาดขวด");
  await expect(dlg.getByRole("button", { name: /เพิ่ม 1/ })).toHaveCount(0);
  await expect(dlg).toContainText("ขายได้จนกว่าจะรับของหรือนับสต็อก · ระบบตรวจตอนนับสต็อก");
  await page.screenshot({ path: `${PROOF}/AC5-pos-modal-base.png` });
  await dlg.getByRole("button", { name: "ยกเลิก" }).click();

  // 2+ blockers (Jameson + Gin) — names listed, no field
  await openOrderScreen(page, [{ kind: "stockMode", mode: "multi" }]);
  await page.getByRole("button", { name: "ยังมีของ — สิงห์" }).click();
  await expect(dlg).toContainText("ระบบนับ Jameson, Gin = 0");
  await expect(dlg.getByLabel("เหลือประมาณ (ไม่ใส่ก็ได้)")).toHaveCount(0);
  await expect(dlg).toContainText("หมดมากกว่า 1 อย่าง — เปิดขายได้โดยไม่ระบุจำนวน (ระบุจำนวนได้เมื่อหมดเพียง 1 อย่าง)");
  await page.screenshot({ path: `${PROOF}/AC5-pos-modal-multi.png` });
});

test("AC 6: submit with 1 container sends claimedQty '700', shows pending then Toast, brings tile back without changing cart; empty qty omits claimedQty", async ({
  page,
}) => {
  await openOrderScreen(page, [
    { kind: "stockMode", mode: "single" },
    { kind: "overrideDelay", ms: 800 },
  ]);
  // Add an item to cart to verify cart stays unchanged
  await page.getByRole("button", { name: /^โมฮิโต้/ }).click();
  await page.getByRole("dialog", { name: "โมฮิโต้" }).getByRole("button", { name: /เพิ่มลงตะกร้า/ }).click();
  await expect(page.getByRole("complementary", { name: "ตะกร้า" })).toContainText("1 รายการ");

  await page.getByRole("button", { name: "ยังมีของ — สิงห์" }).click();
  const dlg = modal(page);
  await dlg.getByRole("button", { name: "เพิ่ม 1 ขวด" }).click();
  await expect(dlg.getByLabel("เหลือประมาณ (ไม่ใส่ก็ได้)")).toHaveValue("1");
  await expect(dlg).toContainText("≈ 700 ml (1 ขวด = 700 ml)");

  await dlg.getByRole("button", { name: "เปิดขายต่อ" }).click();
  // Pending locks modal
  await expect(dlg.getByRole("button", { name: "ยกเลิก" })).toBeDisabled();

  await expect(dlg).toBeHidden();
  await expect(toast(page, "เปิดขาย สิงห์ แล้ว")).toBeVisible();
  await expect(page.getByText("ระบบจะตรวจตอนเปิดของใหม่หรือนับสต็อกครั้งถัดไป")).toBeVisible();
  await expect(page.getByRole("button", { name: /^สิงห์ ฿120\.00/ })).toBeEnabled();
  await expect(page.getByRole("button", { name: "ยังมีของ — สิงห์" })).toHaveCount(0);
  await expect(page.getByRole("complementary", { name: "ตะกร้า" })).toContainText("1 รายการ");

  const writes = await overrideWrites(page);
  expect(writes).toHaveLength(1);
  expect(writes[0]?.body).toEqual({ menuItemId: SINGHA_ID, claimedQty: "700" });
  await page.screenshot({ path: `${PROOF}/AC6-pos-claim-success.png` });

  // Empty qty omits claimedQty key
  await openOrderScreen(page, [{ kind: "stockMode", mode: "noContainer" }]);
  await page.getByRole("button", { name: "ยังมีของ — สิงห์" }).click();
  await modal(page).getByRole("button", { name: "เปิดขายต่อ" }).click();
  await expect(modal(page)).toBeHidden();
  await expect(toast(page, "เปิดขาย สิงห์ แล้ว")).toBeVisible();
  const noQtyWrites = await overrideWrites(page);
  expect(noQtyWrites).toHaveLength(1);
  expect(noQtyWrites[0]?.body).toEqual({ menuItemId: SINGHA_ID });
  expect("claimedQty" in (noQtyWrites[0]?.body ?? {})).toBe(false);
});

test("AC 7: 200 empty overrides shows already-open or closed-meanwhile info Toast", async ({ page }) => {
  // Already open
  await openOrderScreen(page, [
    { kind: "stockMode", mode: "single" },
    { kind: "overrideResult", result: "alreadyOpen" },
  ]);
  await page.getByRole("button", { name: "ยังมีของ — สิงห์" }).click();
  await modal(page).getByRole("button", { name: "เปิดขายต่อ" }).click();
  await expect(modal(page)).toBeHidden();
  await expect(toast(page, "สิงห์ ขายได้แล้ว")).toBeVisible();
  await expect(page.getByRole("button", { name: /^สิงห์ ฿120\.00/ })).toBeEnabled();
  await page.screenshot({ path: `${PROOF}/AC7-pos-already-open.png` });

  // Closed meanwhile
  await openOrderScreen(page, [
    { kind: "stockMode", mode: "single" },
    { kind: "overrideResult", result: "closed" },
  ]);
  await page.getByRole("button", { name: "ยังมีของ — สิงห์" }).click();
  await modal(page).getByRole("button", { name: "เปิดขายต่อ" }).click();
  await expect(modal(page)).toBeHidden();
  await expect(toast(page, "สิงห์ ถูกปิดขายแล้ว")).toBeVisible();
  await expect(page.getByRole("button", { name: "สิงห์ หมด" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "ยังมีของ — สิงห์" })).toHaveCount(0);
  await page.screenshot({ path: `${PROOF}/AC7-pos-closed-meanwhile.png` });
});

test("AC 8: handles network error, invalid qty, 400 badQty, 400 secondBlocker, 403, disconnect while open, and 404", async ({
  page,
}) => {
  // Network failure — Toast error, modal stays, qty kept
  await openOrderScreen(page, [
    { kind: "stockMode", mode: "single" },
    { kind: "overrideFail", fail: "network" },
  ]);
  await page.getByRole("button", { name: "ยังมีของ — สิงห์" }).click();
  const dlg = modal(page);
  await dlg.getByLabel("เหลือประมาณ (ไม่ใส่ก็ได้)").fill("1");
  await dlg.getByRole("button", { name: "เปิดขายต่อ" }).click();
  await expect(toast(page, "เปิดขายไม่สำเร็จ — กดอีกครั้ง")).toBeVisible();
  await expect(dlg).toBeVisible();
  await expect(dlg.getByLabel("เหลือประมาณ (ไม่ใส่ก็ได้)")).toHaveValue("1");
  await page.screenshot({ path: `${PROOF}/AC8-pos-network-error.png` });

  // Client validation: 0 and "abc" — field error, no request
  const writesBefore = (await overrideWrites(page)).length;
  await dlg.getByLabel("เหลือประมาณ (ไม่ใส่ก็ได้)").fill("0");
  await dlg.getByRole("button", { name: "เปิดขายต่อ" }).click();
  await expect(dlg).toContainText("ใส่จำนวนมากกว่า 0 หรือเว้นว่างไว้");
  await dlg.getByLabel("เหลือประมาณ (ไม่ใส่ก็ได้)").fill("abc");
  await dlg.getByRole("button", { name: "เปิดขายต่อ" }).click();
  await expect(dlg).toContainText("ใส่จำนวนมากกว่า 0 หรือเว้นว่างไว้");
  expect((await overrideWrites(page)).length).toBe(writesBefore);

  // 400 with one blocker — server message under the field
  await control(page, { kind: "overrideFail", fail: "badQty" });
  await dlg.getByLabel("เหลือประมาณ (ไม่ใส่ก็ได้)").fill("2");
  await dlg.getByRole("button", { name: "เปิดขายต่อ" }).click();
  await expect(dlg).toContainText("จำนวนไม่ถูกต้อง");

  // 400 secondBlocker — refetch switches to 2+ mode + Alert
  await control(page, { kind: "overrideFail", fail: "secondBlocker" });
  await dlg.getByRole("button", { name: "เปิดขายต่อ" }).click();
  await expect(dlg).toContainText("มีวัตถุดิบหมดเพิ่ม");
  await expect(dlg).toContainText("เปิดขายต่อได้โดยไม่ระบุจำนวน");
  await expect(dlg.getByLabel("เหลือประมาณ (ไม่ใส่ก็ได้)")).toHaveCount(0);
  await page.screenshot({ path: `${PROOF}/AC8-pos-second-blocker.png` });

  // 403 — error inside modal
  await control(page, { kind: "overrideFail", fail: "forbidden" });
  await dlg.getByRole("button", { name: "เปิดขายต่อ" }).click();
  await expect(dlg).toContainText("ต้องใช้สิทธิ์ เปิด/ปิดขายเมนู");
  await expect(dlg.getByRole("button", { name: "เปิดขายต่อ" })).toBeDisabled();
  await page.screenshot({ path: `${PROOF}/AC8-pos-forbidden.png` });

  // Disconnected while open — button disabled + offline Alert
  await openOrderScreen(page, [{ kind: "stockMode", mode: "single" }]);
  await page.getByRole("button", { name: "ยังมีของ — สิงห์" }).click();
  await setSocketStatus(page, false);
  await expect(dlg).toContainText("การเชื่อมต่อขาด", { timeout: 6_000 });
  await expect(dlg.getByRole("button", { name: "เปิดขายต่อ" })).toBeDisabled();

  // 404 — close, Toast "ไม่พบเมนูนี้แล้ว", refetch
  await openOrderScreen(page, [
    { kind: "stockMode", mode: "single" },
    { kind: "overrideFail", fail: "missing" },
  ]);
  await page.getByRole("button", { name: "ยังมีของ — สิงห์" }).click();
  await dlg.getByRole("button", { name: "เปิดขายต่อ" }).click();
  await expect(dlg).toBeHidden();
  await expect(toast(page, "ไม่พบเมนูนี้แล้ว")).toBeVisible();
});

test("AC 9: partial variant block disables that radio with หมด + ยังมีของ, modal stacks over sheet, success makes variant selectable", async ({
  page,
}) => {
  await openOrderScreen(page, [{ kind: "stockMode", mode: "partial" }]);
  await page.getByRole("button", { name: /^โมฮิโต้/ }).click();
  const sheet = page.getByRole("dialog", { name: "โมฮิโต้" });
  await expect(sheet).toBeVisible();

  const regularRadio = sheet.getByRole("radio", { name: /ปกติ/ });
  const largeRadio = sheet.getByRole("radio", { name: /ใหญ่/ });
  await expect(regularRadio).toBeChecked();
  await expect(largeRadio).toBeDisabled();
  await expect(sheet.getByText("หมด", { exact: true })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "ยังมีของ — โมฮิโต้" })).toBeEnabled();
  await page.screenshot({ path: `${PROOF}/AC9-pos-partial-variant.png` });

  await sheet.getByRole("button", { name: "ยังมีของ — โมฮิโต้" }).click();
  const dlg = modal(page);
  await expect(dlg).toBeVisible();
  await expect(dlg).toContainText("ระบบนับ Gin = 0 ขวด");
  await dlg.getByRole("button", { name: "เปิดขายต่อ" }).click();
  await expect(dlg).toBeHidden();

  // Back on the item sheet with ใหญ่ now selectable
  await expect(sheet).toBeVisible();
  await expect(largeRadio).toBeEnabled();
  await largeRadio.click();
  await expect(largeRadio).toBeChecked();
  await page.screenshot({ path: `${PROOF}/AC9-pos-partial-restored.png` });
});

test("AC 10: 409 out_of_stock voids two lines of same item, ยังมีของ on one revives both and resend succeeds", async ({
  page,
}) => {
  await openOrderScreen(page);

  // Add โมฮิโต้ ปกติ with note "หมดสต็อกทดสอบ"
  await page.getByRole("button", { name: /^โมฮิโต้/ }).click();
  let sheet = page.getByRole("dialog", { name: "โมฮิโต้" });
  await sheet.getByRole("textbox", { name: "หมายเหตุ (ไม่บังคับ)" }).fill("หมดสต็อกทดสอบ");
  await sheet.getByRole("button", { name: /เพิ่มลงตะกร้า/ }).click();

  // Add โมฮิโต้ ใหญ่ with note "หมดสต็อกทดสอบ"
  await page.getByRole("button", { name: /^โมฮิโต้/ }).click();
  sheet = page.getByRole("dialog", { name: "โมฮิโต้" });
  await sheet.getByRole("radio", { name: /ใหญ่/ }).click();
  await sheet.getByRole("textbox", { name: "หมายเหตุ (ไม่บังคับ)" }).fill("หมดสต็อกทดสอบ");
  await sheet.getByRole("button", { name: /เพิ่มลงตะกร้า/ }).click();

  // Send → 409 out_of_stock on both lines
  await page.getByRole("button", { name: "ส่งออเดอร์" }).click();
  const cart = page.getByRole("complementary", { name: "ตะกร้า" });
  await expect(cart).toContainText("ลบออก หรือกด ยังมีของ ถ้ามีของที่ชั้นจริง");
  await expect(cart.getByText("สต็อก", { exact: true })).toHaveCount(2);
  await expect(cart.getByText("ระบบนับ Jameson = 0")).toHaveCount(2);
  await expect(cart.getByRole("button", { name: "ยังมีของ — โมฮิโต้" })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "ส่งออเดอร์" })).toBeDisabled();
  await page.screenshot({ path: `${PROOF}/AC10-pos-void-lines.png` });

  // Claim on the first void line → revives both lines
  await cart.getByRole("button", { name: "ยังมีของ — โมฮิโต้" }).first().click();
  const dlg = modal(page);
  await expect(dlg).toContainText("ระบบนับ Jameson = 0 ขวด");
  await dlg.getByRole("button", { name: "เปิดขายต่อ" }).click();
  await expect(dlg).toBeHidden();

  await expect(cart.getByRole("button", { name: "ยังมีของ — โมฮิโต้" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "ส่งออเดอร์" })).toBeEnabled();
  await page.screenshot({ path: `${PROOF}/AC10-pos-void-revived.png` });

  // Resend succeeds
  await page.getByRole("button", { name: "ส่งออเดอร์" }).click();
  await expect(page).toHaveURL(/visit=/);
  await expect(page.getByText("ส่งออเดอร์ T3 แล้ว · 2 รายการ")).toBeVisible();
});
