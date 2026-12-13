import { expect, test, type Locator, type Page, type Request } from "@playwright/test";

// BRIEF-146 AC 1–13 — a guest buys tickets on the public page, pays and opens the e-ticket, on the MSW mocks.
// Clock: พฤ. 10 ธ.ค. 2569 19:56 Bangkok. No login (a fresh context per test).
test.use({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });

interface Refusal {
  code: string;
  data?: Record<string, unknown>;
  retryAfter?: number;
}

interface TicketControls {
  holdRefusal?: Refusal;
  slipRefusal?: Refusal;
  eventsFail?: true;
  eventsDelayMs?: number;
  slipDelayMs?: number;
}

interface TurnstileStubWindow {
  turnstile: {
    render: (el: HTMLElement, opts: { sitekey: string; callback: (token: string) => void }) => string;
    reset: (id?: string) => void;
    remove: (id?: string) => void;
  };
  __turnstileResets?: number;
}

const NOW = new Date("2026-12-10T12:56:00Z");
const PROOF = "../../.field-kit/proof";
const STORAGE = "mock-public-site";

const VINYL = "e1500000-0000-4000-8000-000000000002";
const ACOUSTIC = "e1500000-0000-4000-8000-000000000001";
const UNKNOWN = "e1500000-0000-4000-8000-000000000099";
const TITLE = "Vinyl Night vol.3";
const TOKEN = "A".repeat(43);
const HOLD_KEY = `ticket-hold:${VINYL}`;
const BUY = `/events/${VINYL}/tickets`;
const E_TICKET = `${BUY}/${TOKEN}`;

const HOLDS_PATH = /\/api\/public\/events\/[0-9a-f-]{36}\/holds$/;
const SLIP_PATH = /\/api\/public\/holds\/[0-9a-f-]{36}\/slip$/;

const NAME = "ชื่อ (ใช้ตรวจที่ประตู)";
const CONSENT = "ยินยอมให้ร้านเก็บชื่อและเบอร์โทรเพื่อออกตั๋วและตรวจที่ประตู · ลบเบอร์โทร 30 วันหลังวันงาน";
const SLIP_DROP = "วางรูปสลิป หรือแตะเพื่อเลือก";
const FALLBACK = "ส่งไม่สำเร็จ — ลองอีกครั้ง";

/** Every request the page makes (MSW answers in the service worker, so `page.route` cannot see them). */
function track(page: Page): Request[] {
  const seen: Request[] = [];
  page.on("request", (request) => seen.push(request));
  return seen;
}

const posts = (seen: Request[], path: RegExp) =>
  seen.filter((request) => request.method() === "POST" && path.test(new URL(request.url()).pathname));

async function stubTurnstile(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as TurnstileStubWindow;
    let callback: ((token: string) => void) | undefined;
    w.turnstile = {
      render(_el, opts) {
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
async function preset(page: Page, controls: TicketControls) {
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key, value), [STORAGE, JSON.stringify(controls)] as const);
}

/** Changes the controls on the page that is already open. */
async function setControls(page: Page, controls: TicketControls) {
  await page.evaluate(([key, value]) => sessionStorage.setItem(key, value), [STORAGE, JSON.stringify(controls)] as const);
}

/** `install` = a clock that runs and can be moved (the timer cases); otherwise the time stands still. */
async function visit(
  page: Page,
  path: string,
  options: { controls?: TicketControls; clock?: "install" } = {},
): Promise<Request[]> {
  await stubTurnstile(page);
  if (options.controls) await preset(page, options.controls);
  const seen = track(page);
  if (options.clock === "install") await page.clock.install({ time: NOW });
  else await page.clock.setFixedTime(NOW);
  await page.goto(path);
  return seen;
}

const resets = (page: Page) => page.evaluate(() => (window as unknown as TurnstileStubWindow).__turnstileResets ?? 0);
const storedHold = (page: Page) => page.evaluate((key) => sessionStorage.getItem(key), HOLD_KEY);

const eventCard = (page: Page) => page.getByRole("article", { name: TITLE, exact: true });
const buyForm = (page: Page) => page.getByRole("form", { name: "ซื้อตั๋ว", exact: true });
const nameField = (page: Page) => page.getByLabel(NAME, { exact: true });
const phoneField = (page: Page) => page.getByLabel("เบอร์โทร", { exact: true });
const qty = (page: Page) => page.getByRole("status", { name: "จำนวน", exact: true });
const total = (page: Page) => page.getByRole("status", { name: "ยอดรวม", exact: true });
const plus = (page: Page) => page.getByRole("button", { name: "เพิ่มจำนวน", exact: true });
const minus = (page: Page) => page.getByRole("button", { name: "ลดจำนวน", exact: true });
const buy = (page: Page) => page.getByRole("button", { name: "ไปชำระเงิน", exact: true });
const payHeading = (page: Page) => page.getByRole("heading", { name: "ชำระเงิน · 2 ใบ", exact: true });
const qr = (page: Page) => page.getByRole("img", { name: "พร้อมเพย์", exact: true });
const timer = (page: Page) => page.getByRole("timer");
const slipInput = (page: Page) => page.getByLabel("รูปสลิป", { exact: true });
const ticket = (page: Page, code: string) => page.getByRole("article", { name: `ตั๋ว ${code}`, exact: true });

// HeroUI v3 keeps the checkbox input under its drawn box, so a click goes to the label.
const tickConsent = (page: Page) =>
  page.locator("label").filter({ has: page.getByRole("checkbox", { name: CONSENT }) }).click();

async function fillBuyForm(page: Page, options: { qty?: number } = {}) {
  await nameField(page).fill("บี");
  await phoneField(page).fill("081-234-5678");
  for (let n = 1; n < (options.qty ?? 2); n += 1) await plus(page).click();
  await tickConsent(page);
  await expect(page.getByRole("checkbox", { name: CONSENT })).toBeChecked();
}

/** Buys two tickets and lands on the pay step. */
async function holdTickets(page: Page, options: { controls?: TicketControls; clock?: "install" } = {}): Promise<Request[]> {
  const seen = await visit(page, BUY, options);
  await fillBuyForm(page);
  await buy(page).click();
  await expect(payHeading(page)).toBeVisible();
  return seen;
}

/** A small real JPEG: the page decodes and resizes the picked file before it sends it. */
async function slipFile(page: Page) {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 8;
    canvas.height = 8;
    return canvas.toDataURL("image/jpeg");
  });
  return { name: "slip.jpg", mimeType: "image/jpeg", buffer: Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64") };
}

const pickSlip = async (page: Page) => slipInput(page).setInputFiles(await slipFile(page));

async function expectAlert(page: Page, status: "danger" | "warning" | "accent", title: string, body?: string): Promise<Locator> {
  const alert = page.getByRole("alert").filter({ hasText: title });
  await expect(alert).toBeVisible();
  if (body !== undefined) await expect(alert).toContainText(body);
  await expect(alert).toHaveClass(new RegExp(`alert--${status}`));
  return alert;
}

async function expectContact(within: Locator) {
  await expect(within.getByRole("link", { name: "LINE", exact: true })).toHaveAttribute(
    "href",
    "https://line.me/R/ti/p/@theloftbar",
  );
  await expect(within.getByRole("link", { name: "081-234-0000", exact: true })).toHaveAttribute("href", "tel:0812340000");
}

const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

async function box(locator: Locator) {
  const bounds = await locator.boundingBox();
  if (!bounds) throw new Error("not on screen");
  return bounds;
}

test.describe("AC 1–2 — the buy step", () => {
  test("AC 1 — event, price, seats, fields, caps, total, consent, bot check and hint", async ({ page }) => {
    await visit(page, BUY);
    await expect(page.getByRole("heading", { level: 1, name: TITLE, exact: true })).toBeVisible();
    await expect(eventCard(page)).toContainText("ส. 12 ธ.ค. 2569 · 20:00–01:00 · THE LOFT BAR");
    await expect(eventCard(page).getByText("฿300.00", { exact: true })).toBeVisible();
    await expect(eventCard(page).getByText("เหลือ 8 ใบ", { exact: true })).toBeVisible();
    await expect(nameField(page)).toHaveValue("");
    await expect(phoneField(page)).toHaveValue("");
    await expect(qty(page)).toHaveText("1");
    await expect(minus(page)).toBeDisabled();
    await expect(buyForm(page)).toContainText("สูงสุด 6 ใบต่อครั้ง · 6 ใบต่อเบอร์ต่องาน");
    await expect(total(page)).toHaveText("฿300.00");
    await expect(page.getByRole("checkbox", { name: CONSENT })).not.toBeChecked();
    await expect(page.getByRole("button", { name: "นโยบายความเป็นส่วนตัว", exact: true })).toBeVisible();
    await expect(buy(page)).toBeEnabled();
    await expect(buyForm(page)).toContainText("กดแล้วระบบถือที่ให้ 15 นาทีระหว่างชำระเงิน");
    await page.screenshot({ path: `${PROOF}/AC1-buy-default.png`, fullPage: true });
  });

  test("AC 2 — the total follows the stepper and + stops at 6", async ({ page }) => {
    await visit(page, BUY);
    await plus(page).click();
    await expect(qty(page)).toHaveText("2");
    await expect(total(page)).toHaveText("฿600.00");
    for (let n = 2; n < 6; n += 1) await plus(page).click();
    await expect(qty(page)).toHaveText("6");
    await expect(total(page)).toHaveText("฿1,800.00");
    await expect(plus(page)).toBeDisabled();
    await page.screenshot({ path: `${PROOF}/AC2-buy-capped.png`, fullPage: true });
    await minus(page).click();
    await expect(total(page)).toHaveText("฿1,500.00");
    await expect(plus(page)).toBeEnabled();
  });
});

test("AC 3 — a blank name, a short phone and no consent: three points, no request", async ({ page }) => {
  const seen = await visit(page, BUY);
  await phoneField(page).fill("123");
  await buy(page).click();
  await expectAlert(page, "danger", "ยังซื้อไม่ได้ — แก้ 3 จุด", "ใส่ชื่อ แก้เบอร์โทร และติ๊กยินยอม");
  await expect(page.getByText("กรุณากรอกชื่อ", { exact: true })).toBeVisible();
  await expect(page.getByText("เบอร์โทรไม่ถูกต้อง", { exact: true })).toBeVisible();
  await expect(page.getByText(CONSENT, { exact: true })).toHaveClass(/text-text-danger/);
  expect(posts(seen, HOLDS_PATH)).toHaveLength(0);
  await page.screenshot({ path: `${PROOF}/AC3-buy-invalid.png`, fullPage: true });
});

test("AC 4 — a valid submit holds the seats and shows the amount-locked QR with the timer", async ({ page }) => {
  const seen = await visit(page, BUY, { clock: "install" });
  await fillBuyForm(page);
  await buy(page).click();
  await expect(page.getByRole("button", { name: /กำลังถือที่…/ })).toBeVisible();

  await expect(payHeading(page)).toBeVisible();
  expect(posts(seen, HOLDS_PATH)).toHaveLength(1);
  const [hold] = posts(seen, HOLDS_PATH);
  expect(hold?.url()).toContain(`/api/public/events/${VINYL}/holds`);
  expect(hold?.postDataJSON()).toEqual({
    buyerName: "บี",
    buyerPhone: "081-234-5678",
    qty: 2,
    consent: true,
    turnstileToken: "e2e-token",
  });
  expect(hold?.headers()["idempotency-key"]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  await expect(page.getByText("PromptPay · ยอดล็อก ห้ามแก้จำนวน", { exact: true })).toBeVisible();
  await expect(qr(page)).toBeVisible();
  await expect(page.getByText("฿600.00", { exact: true })).toBeVisible();
  await page.clock.fastForward(1000);
  await expect(timer(page)).toHaveText(/ถือที่ เหลือ 14:5\d/);
  await page.screenshot({ path: `${PROOF}/AC4-pay-default.png`, fullPage: true });
});

test.describe("AC 5 — buy refusals", () => {
  async function refused(page: Page, holdRefusal: Refusal, options: { qty?: number } = {}) {
    const seen = await visit(page, BUY, { controls: { holdRefusal } });
    await fillBuyForm(page, options);
    expect(await resets(page)).toBe(0);
    await buy(page).click();
    await expect.poll(() => resets(page)).toBe(1);
    expect(posts(seen, HOLDS_PATH)).toHaveLength(1);
  }

  test("BOT_CHECK_FAILED", async ({ page }) => {
    await refused(page, { code: "BOT_CHECK_FAILED" });
    await expectAlert(page, "danger", "ยืนยันว่าไม่ใช่บอทไม่สำเร็จ", "ติ๊กยืนยันอีกครั้งแล้วกดซื้อ");
    await expect(nameField(page)).toHaveValue("บี");
    await page.screenshot({ path: `${PROOF}/AC5-buy-bot.png`, fullPage: true });
  });

  test("HOLD_LIMIT per_phone with 1 left sets the quantity to 1", async ({ page }) => {
    await refused(page, { code: "HOLD_LIMIT", data: { reason: "per_phone", remaining: 1 } });
    await expectAlert(page, "warning", "เกินจำนวนที่ซื้อได้", "เบอร์นี้ซื้อได้อีก 1 ใบ");
    await expect(qty(page)).toHaveText("1");
    await expect(plus(page)).toBeDisabled();
    await page.screenshot({ path: `${PROOF}/AC5-buy-per-phone.png`, fullPage: true });
  });

  test("HOLD_LIMIT per_phone with none left blocks the button until the phone changes", async ({ page }) => {
    await refused(page, { code: "HOLD_LIMIT", data: { reason: "per_phone", remaining: 0 } });
    await expectAlert(page, "warning", "เกินจำนวนที่ซื้อได้", "เบอร์นี้ซื้อครบแล้ว");
    await expect(buy(page)).toBeDisabled();
    await page.screenshot({ path: `${PROOF}/AC5-buy-per-phone-full.png`, fullPage: true });
    await phoneField(page).fill("081-999-9999");
    await expect(buy(page)).toBeEnabled();
  });

  test("HOLD_LIMIT per_order", async ({ page }) => {
    await refused(page, { code: "HOLD_LIMIT", data: { reason: "per_order", remaining: 6 } });
    await expectAlert(
      page,
      "accent",
      "สูงสุด 6 ใบต่อครั้ง",
      "ปุ่ม + ปิดแล้ว · ต้องการมากกว่านี้ ซื้ออีกครั้งด้วยเบอร์เดิมได้รวมไม่เกิน 6 ใบต่องาน",
    );
    await page.screenshot({ path: `${PROOF}/AC5-buy-per-order.png`, fullPage: true });
  });

  test("HOLD_LIMIT rate shows the wait from Retry-After", async ({ page }) => {
    await refused(page, { code: "HOLD_LIMIT", data: { reason: "rate", remaining: 0 }, retryAfter: 60 });
    await expectAlert(page, "warning", "ลองบ่อยเกินไป", "ลองใหม่ได้อีกครั้งใน 1 นาที");
    await page.screenshot({ path: `${PROOF}/AC5-buy-rate.png`, fullPage: true });
  });

  test("RATE_LIMITED shows the wait from Retry-After", async ({ page }) => {
    await refused(page, { code: "RATE_LIMITED", retryAfter: 7200 });
    await expectAlert(page, "warning", "ลองบ่อยเกินไป", "ลองใหม่ได้อีกครั้งใน 2 ชม.");
  });

  test("SOLD_OUT with 3 left sets the quantity to 3", async ({ page }) => {
    await refused(page, { code: "SOLD_OUT", data: { available: 3 } }, { qty: 4 });
    await expectAlert(
      page,
      "warning",
      "ตั๋วเหลือ 3 ใบ",
      "ขอ 4 ใบไม่ได้ — ลดเหลือ 3 ใบแล้วกดซื้อ · นับหลังหักคนที่กำลังชำระเงินอยู่",
    );
    await expect(qty(page)).toHaveText("3");
    await expect(plus(page)).toBeDisabled();
    await page.screenshot({ path: `${PROOF}/AC5-buy-few.png`, fullPage: true });
  });

  test("SOLD_OUT with none left shows the sold-out block", async ({ page }) => {
    await refused(page, { code: "SOLD_OUT", data: { available: 0 } });
    await expect(page.getByRole("heading", { name: "ตั๋วหมดแล้ว", exact: true })).toBeVisible();
    await expect(
      page.getByText("อาจมีที่ว่างกลับมาถ้าการถือที่หมดเวลา ลองอีกครั้งในอีกไม่กี่นาที · ไม่มีคิวรอ", { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "ลองอีกครั้ง", exact: true })).toBeVisible();
    await expect(buyForm(page)).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC5-buy-sold-out.png`, fullPage: true });
  });

  test("VALIDATION_ERROR shows the API message", async ({ page }) => {
    await refused(page, { code: "VALIDATION_ERROR" });
    await expectAlert(page, "danger", "ข้อมูลการซื้อไม่ถูกต้อง");
  });

  test("any other refusal", async ({ page }) => {
    await refused(page, { code: "RESERVATION_CONFLICT" });
    await expectAlert(page, "danger", FALLBACK);
    await expect(buy(page)).toBeEnabled();
  });
});

test("AC 6 — under 2 minutes the timer warns; after expiry the slip can still be sent", async ({ page }) => {
  await holdTickets(page, { clock: "install" });
  const expiresAt = await page.evaluate((key) => {
    const stored: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return (stored as { expiresAt: string } | null)?.expiresAt ?? "";
  }, HOLD_KEY);
  // 13 min 55 s into the hold, to the second.
  await page.clock.pauseAt(Date.parse(expiresAt) - 65_000);
  await expect(timer(page)).toHaveText("เหลือ 01:05");
  await expect(timer(page).locator(".chip--warning")).toHaveCount(1);
  await expectAlert(page, "warning", "เหลือเวลาไม่ถึง 2 นาที", "ชำระแล้วส่งสลิปเลย — หมดเวลาแล้วยังส่งได้ถ้ายังมีที่");
  await page.screenshot({ path: `${PROOF}/AC6-pay-near.png`, fullPage: true });

  await page.clock.fastForward("02:00");
  await expect(timer(page)).toHaveText("หมดเวลาถือที่");
  await expect(timer(page).locator(".chip--danger")).toHaveCount(1);
  await expectAlert(
    page,
    "warning",
    "หมดเวลาถือที่แล้ว",
    "ยังโอนและส่งสลิปได้ — ถ้ายังมีที่ว่าง ระบบออกตั๋วให้ ถ้าเต็ม ร้านจะคืนเงิน",
  );
  await expect(slipInput(page)).toBeEnabled();
  await expect(qr(page)).toBeVisible();
  await page.screenshot({ path: `${PROOF}/AC6-pay-expired.png`, fullPage: true });
});

test("AC 7 — a picked slip is sent at once and the e-ticket opens", async ({ page }) => {
  const seen = await holdTickets(page, { controls: { slipDelayMs: 1000 } });
  await pickSlip(page);
  await expect(page.getByText("กำลังตรวจสลิป… อย่าปิดหน้านี้", { exact: true })).toBeVisible();
  await expect(slipInput(page)).toBeDisabled();
  await page.screenshot({ path: `${PROOF}/AC7-pay-checking.png`, fullPage: true });

  await expect(page).toHaveURL(new RegExp(`/events/${VINYL}/tickets/${TOKEN}$`));
  await expect(ticket(page, "K7Q2MD")).toBeVisible();
  const sent = posts(seen, SLIP_PATH);
  expect(sent).toHaveLength(1);
  const body = sent[0]?.postDataJSON() as { image: string };
  expect(Object.keys(body)).toEqual(["image"]);
  expect(body.image).toMatch(/^\/9j\//);
  expect(await storedHold(page)).toBeNull();
});

test.describe("AC 8 — slip refusals", () => {
  test("the hold stays and another slip can be sent", async ({ page }) => {
    const seen = await holdTickets(page);
    let sent = 0;
    const refuse = async (code: string) => {
      await setControls(page, { slipRefusal: { code } });
      await pickSlip(page);
      sent += 1;
      await expect.poll(() => posts(seen, SLIP_PATH).length).toBe(sent);
    };
    const stillOpen = async () => {
      await expect(slipInput(page)).toBeEnabled();
      await expect(qr(page)).toBeVisible();
    };

    await refuse("SLIP_ALREADY_USED");
    await expectAlert(page, "danger", "สลิปนี้ถูกใช้ไปแล้ว", "ส่งสลิปของการโอนครั้งนี้");
    await stillOpen();
    await page.screenshot({ path: `${PROOF}/AC8-pay-slip-used.png`, fullPage: true });

    await refuse("SLIP_AMOUNT_MISMATCH");
    const mismatch = await expectAlert(page, "danger", "ยอดในสลิปไม่ตรง — ติดต่อร้าน", "ต้องโอน ฿600.00");
    await expectContact(mismatch);
    await stillOpen();
    await page.screenshot({ path: `${PROOF}/AC8-pay-mismatch.png`, fullPage: true });

    for (const [code, message] of [
      ["SLIP_INVALID", "อ่านสลิปไม่ได้ — สแกนใหม่หรือถ่ายรูป"],
      ["SLIP_PENDING", "สลิปกรุงเทพฯ ยังไม่พร้อม — รอ 5 นาทีแล้วสแกนใหม่"],
      ["SLIP_SERVICE_UNAVAILABLE", "ตรวจสลิปไม่ได้ชั่วคราว"],
    ] as const) {
      await refuse(code);
      await expectAlert(page, "danger", message);
      await stillOpen();
    }

    for (const [code, message] of [
      ["SLIP_WRONG_RECEIVER", "โอนเข้าบัญชีอื่น"],
      ["SLIP_RECEIVER_UNCLEAR", "ตรวจบัญชีรับไม่ชัด — ยืนยันด้วยตนเอง"],
    ] as const) {
      await refuse(code);
      await expectContact(await expectAlert(page, "danger", message));
      await stillOpen();
    }

    await refuse("INTERNAL_ERROR");
    await expectAlert(page, "danger", FALLBACK);
    await stillOpen();

    // A dropped file is sent the same way as a picked one.
    await setControls(page, { slipRefusal: { code: "SLIP_INVALID" } });
    const dataTransfer = await page.evaluateHandle(async () => {
      const canvas = document.createElement("canvas");
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg"));
      const transfer = new DataTransfer();
      if (blob) transfer.items.add(new File([blob], "slip.jpg", { type: "image/jpeg" }));
      return transfer;
    });
    await page.getByText(SLIP_DROP, { exact: true }).dispatchEvent("drop", { dataTransfer });
    await expect.poll(() => posts(seen, SLIP_PATH).length).toBe(sent + 1);
    await expectAlert(page, "danger", "อ่านสลิปไม่ได้ — สแกนใหม่หรือถ่ายรูป");

    await setControls(page, { slipRefusal: { code: "NOT_FOUND" } });
    await pickSlip(page);
    await expect(buyForm(page)).toBeVisible();
    await expect(payHeading(page)).toHaveCount(0);
    expect(await storedHold(page)).toBeNull();
  });

  test("HOLD_EXPIRED_SOLD_OUT ends the hold: no QR, no drop, refund contact", async ({ page }) => {
    await holdTickets(page, { controls: { slipRefusal: { code: "HOLD_EXPIRED_SOLD_OUT" } } });
    await pickSlip(page);
    const alert = await expectAlert(
      page,
      "danger",
      "ที่เต็มแล้ว — ออกตั๋วไม่ได้",
      "เราได้รับสลิป ฿600.00 แล้ว กรุณาติดต่อร้านเพื่อคืนเงิน",
    );
    await expectContact(alert);
    await expect(qr(page)).toHaveCount(0);
    await expect(slipInput(page)).toHaveCount(0);
    await expect(timer(page)).toHaveText("หมดเวลาถือที่");
    expect(await storedHold(page)).toBeNull();
    await page.screenshot({ path: `${PROOF}/AC8-pay-expired-sold-out.png`, fullPage: true });
  });
});

test("AC 9 — the e-ticket page: one card per ticket with its QR, code and status", async ({ page }) => {
  await visit(page, E_TICKET);
  await expect(page.getByRole("heading", { level: 1, name: TITLE, exact: true })).toBeVisible();
  await expect(page.getByText("ตั๋วอิเล็กทรอนิกส์ · คุณบี", { exact: true })).toBeVisible();
  await expect(page.getByText("ส. 12 ธ.ค. 2569 · 20:00 · THE LOFT BAR", { exact: true })).toBeVisible();
  await expect(
    page.getByText("ตั๋วแต่ละใบมี QR + รหัส 6 ตัวของตัวเอง · เก็บลิงก์นี้ไว้", { exact: true }),
  ).toBeVisible();

  const used = ticket(page, "K7Q2MD");
  const unused = ticket(page, "K7Q2ME");
  await expect(page.getByRole("article")).toHaveCount(2);
  for (const [card, code, position] of [
    [used, "K7Q2MD", "ใบที่ 1 / 2"],
    [unused, "K7Q2ME", "ใบที่ 2 / 2"],
  ] as const) {
    await expect(card.getByText(code, { exact: true })).toBeVisible();
    await expect(card.getByText(position, { exact: true })).toBeVisible();
    await expect(card.getByRole("img", { name: `QR ตั๋ว ${code}`, exact: true })).toBeVisible();
    await expect(card.locator("svg")).toHaveCount(1);
    await expect(card.getByText("แสดง QR นี้ที่ประตู · สแกนไม่ได้ให้บอกรหัส 6 ตัว", { exact: true })).toBeVisible();
  }
  await expect(used.getByText("ใช้แล้ว 20:14", { exact: true })).toBeVisible();
  await expect(used).toHaveCSS("opacity", "0.6");
  await expect(unused.getByText("ใช้ได้", { exact: true })).toBeVisible();
  await expect(unused).toHaveCSS("opacity", "1");
  await page.screenshot({ path: `${PROOF}/AC9-ticket-used.png`, fullPage: true });
});

test.describe("AC 10 — the public not-found block", () => {
  for (const [label, slug, path] of [
    ["an unknown e-ticket token", "token", `${BUY}/x`],
    ["an unknown event id", "event", `/events/${UNKNOWN}/tickets`],
    ["an event that is not on sale", "not-on-sale", `/events/${ACOUSTIC}/tickets`],
  ] as const) {
    test(label, async ({ page }) => {
      await visit(page, path);
      await expect(page.getByRole("heading", { name: "ไม่พบหน้านี้", exact: true })).toBeVisible();
      await expect(page.getByText("ลิงก์อาจไม่ถูกต้องหรืออีเวนต์นี้ไม่ได้เปิดขายแล้ว", { exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "ดูอีเวนต์ทั้งหมด", exact: true })).toHaveAttribute("href", "/events");
      await expect(page.getByRole("navigation", { name: "เมนูหลัก" })).toHaveCount(0);
      await expect(buyForm(page)).toHaveCount(0);
      await page.screenshot({ path: `${PROOF}/AC10-not-found-${slug}.png`, fullPage: true });
    });
  }
});

test("AC 11 — a reload keeps the QR and the running timer; เริ่มใหม่ drops the hold", async ({ page }) => {
  const seen = await holdTickets(page, { clock: "install" });
  await page.clock.fastForward(60_000);
  await page.reload();
  await expect(payHeading(page)).toBeVisible();
  await expect(qr(page)).toBeVisible();
  await expect(page.getByText("฿600.00", { exact: true })).toBeVisible();
  await expect(timer(page)).toHaveText(/ถือที่ เหลือ 13:5\d/);
  expect(posts(seen, HOLDS_PATH)).toHaveLength(1);
  await page.screenshot({ path: `${PROOF}/AC11-pay-reloaded.png`, fullPage: true });

  await page.getByRole("button", { name: "เริ่มใหม่", exact: true }).click();
  await expect(buyForm(page)).toBeVisible();
  await expect(payHeading(page)).toHaveCount(0);
  expect(await storedHold(page)).toBeNull();
});

test.describe("AC 12 — no horizontal scroll at 390 and 1280", () => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1280, height: 900 },
  ]) {
    test(`buy, pay and e-ticket at ${viewport.width}`, async ({ page }) => {
      const wide = viewport.width === 1280;
      await page.setViewportSize(viewport);

      await visit(page, BUY);
      await expect(buyForm(page)).toBeVisible();
      expect(await fits(page)).toBe(true);
      const name = await box(nameField(page));
      const phone = await box(phoneField(page));
      if (wide) expect(phone.x).toBeGreaterThan(name.x + name.width);
      else expect(phone.y).toBeGreaterThan(name.y + name.height);
      await page.screenshot({ path: `${PROOF}/AC12-buy-${viewport.width}.png`, fullPage: true });

      await fillBuyForm(page);
      await buy(page).click();
      await expect(payHeading(page)).toBeVisible();
      expect(await fits(page)).toBe(true);
      const code = await box(qr(page));
      const amount = await box(page.getByText("฿600.00", { exact: true }));
      if (wide) expect(amount.x).toBeGreaterThan(code.x + code.width);
      else expect(amount.y).toBeGreaterThan(code.y + code.height);
      await page.screenshot({ path: `${PROOF}/AC12-pay-${viewport.width}.png`, fullPage: true });

      await page.goto(E_TICKET);
      await expect(ticket(page, "K7Q2MD")).toBeVisible();
      expect(await fits(page)).toBe(true);
      const one = await box(ticket(page, "K7Q2MD"));
      const two = await box(ticket(page, "K7Q2ME"));
      if (wide) expect(two.x).toBeGreaterThan(one.x + one.width);
      else expect(two.y).toBeGreaterThan(one.y + one.height);
      await page.screenshot({ path: `${PROOF}/AC12-ticket-${viewport.width}.png`, fullPage: true });
    });
  }
});

test.describe("AC 13 — the events read", () => {
  test("pending shows a spinner", async ({ page }) => {
    await visit(page, BUY, { controls: { eventsDelayMs: 2000 } });
    await expect(page.getByRole("status", { name: "กำลังโหลด", exact: true })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC13-buy-loading.png`, fullPage: true });
    await expect(buyForm(page)).toBeVisible();
  });

  test("a failure shows the retry, which reads again", async ({ page }) => {
    await visit(page, BUY, { controls: { eventsFail: true } });
    await expect(page.getByText("โหลดไม่สำเร็จ", { exact: true })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC13-buy-load-error.png`, fullPage: true });
    // The preset rewrites the controls on a navigation only; the retry reads them on the open page.
    await setControls(page, {});
    await page.getByRole("button", { name: "ลองอีกครั้ง", exact: true }).click();
    await expect(buyForm(page)).toBeVisible();
  });
});
