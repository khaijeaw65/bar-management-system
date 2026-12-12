import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });

const PROOF = "../../.field-kit/proof";

test("AC 11: guest sees หมดชั่วคราว on out_of_stock item, หมด on manual sold_out, and หมดชั่วคราว — ลบออกเพื่อสั่งต่อ on 409 out_of_stock cart line", async ({
  page,
}) => {
  await page.goto("/scan/qr-t3");
  await expect(page.getByText("โต๊ะ T3")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => typeof (window as unknown as { __customerMock?: { stock?: unknown } }).__customerMock?.stock),
    )
    .toBe("function");

  await page.evaluate(() =>
    (window as unknown as { __customerMock: { stock: (v: { stockOut: boolean }) => void } }).__customerMock.stock({
      stockOut: true,
    }),
  );

  await page.getByRole("button", { name: "ดูเมนู" }).click();
  await expect(page).toHaveURL(/\/customer\/menu$/);

  // ช้างดราฟต์ is out_of_stock → หมดชั่วคราว in price slot, no price, not tappable, no add button, no ยังมีของ
  const changCard = page.locator("li").filter({ hasText: "ช้างดราฟต์" });
  await expect(changCard.getByRole("button", { name: "ดู ช้างดราฟต์" })).toBeDisabled();
  await expect(changCard.getByRole("button", { name: "เพิ่ม ช้างดราฟต์" })).toHaveCount(0);
  await expect(changCard).toContainText("หมดชั่วคราว");
  await expect(changCard).not.toContainText("฿120.00");
  await expect(page.getByRole("button", { name: /ยังมีของ/ })).toHaveCount(0);

  // วิสกี้ซาวร์ is manual sold_out → keeps หมด (not หมดชั่วคราว)
  const whiskyCard = page.locator("li").filter({ hasText: "วิสกี้ซาวร์" });
  await expect(whiskyCard.getByRole("button", { name: "ดู วิสกี้ซาวร์" })).toBeDisabled();
  await expect(whiskyCard).toContainText("หมด");
  await expect(whiskyCard).not.toContainText("หมดชั่วคราว");
  await page.screenshot({ path: `${PROOF}/AC11-guest-menu.png` });

  // Add ยำหมูยอ with note "หมดสต็อกทดสอบ" → send → 409 out_of_stock line text
  await page.getByRole("button", { name: "เพิ่ม ยำหมูยอ" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("textbox", { name: "หมายเหตุ (ไม่บังคับ)" }).fill("หมดสต็อกทดสอบ");
  await sheet.getByRole("button", { name: /เพิ่มลงตะกร้า/ }).click();
  await expect(sheet).toBeHidden();

  await page.getByRole("button", { name: "ดูตะกร้า" }).click();
  await expect(page).toHaveURL(/\/customer\/cart$/);
  await page.getByRole("button", { name: "สั่งเลย" }).click();

  await expect(page.getByText("หมดชั่วคราว — ลบออกเพื่อสั่งต่อ")).toBeVisible();
  await expect(page.getByRole("button", { name: "สั่งเลย" })).toBeDisabled();
  await expect(page.getByRole("button", { name: /ยังมีของ/ })).toHaveCount(0);
  await page.screenshot({ path: `${PROOF}/AC11-guest-cart-void.png` });
});
