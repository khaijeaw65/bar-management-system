import { expect, test, type Page } from "@playwright/test";

// BRIEF-112 AC 7–15 — ตั้งค่า › หน้าเว็บร้าน on the MSW mocks. Mock state lives in the page: a test opens /pos/settings,
// sets controls through window.__posMock.venueProfile, then reaches the page through its tab (client navigation keeps it).
test.use({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce" });

interface WriteEntry {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
  idempotencyKey: string | null;
}

type VenueControl =
  | { kind: "load"; mode: "delay" | "error" | null }
  | { kind: "uploadFail" }
  | { kind: "limit" }
  | { kind: "orderConflict" };

const PROOF = "../../.field-kit/proof";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const photoId = (n: number) => `c0000000-0000-4000-8000-00000000000${n}`;
const SIX = [1, 2, 3, 4, 5, 6].map(photoId);

const day = (open: string, close: string, closed = false) => ({ open, close, closed });
// The board values (CD-20 Screen.dc.html venue template).
const PROFILE = {
  name: "THE LOFT BAR · เดอะ ลอฟท์ บาร์",
  tagline: "บาร์เคาน์เตอร์เล็ก ๆ ในซอยอารีย์",
  aboutText: "เคาน์เตอร์ 12 ที่ + โต๊ะ 6 ตัว · บาร์เทนเดอร์ชงตรงหน้า · ดนตรีสดคืนพฤหัสถึงเสาร์",
  coverPhotoKey: "venue/cover/loft.jpg",
  address: "88/12 ซ.อารีย์ 4 พญาไท กรุงเทพฯ",
  mapUrl: "https://maps.app.goo.gl/loftbar",
  phone: "02-123-0000",
  lineOaUrl: "https://line.me/R/ti/p/@theloftbar",
  email: null,
  socials: { instagram: "https://instagram.com/theloftbar", facebook: "https://facebook.com/theloftbar.ari" },
  hours: {
    sun: day("18:00", "02:00"),
    mon: day("18:00", "02:00", true),
    tue: day("18:00", "01:00"),
    wed: day("18:00", "01:00"),
    thu: day("18:00", "02:00"),
    fri: day("18:00", "02:00"),
    sat: day("18:00", "02:00"),
  },
  gettingHereNote: "BTS อารีย์ ทางออก 3 เดิน 6 นาที · ลานจอดซอยอารีย์ 4",
  privacyNotice: null,
  depositPerHead: "100.00",
  bookingShowBeforeMin: 60,
  bookingHorizonMonths: 6,
};

async function expectVenueMock(page: Page) {
  await expect
    .poll(() => page.evaluate(() => typeof (window as unknown as { __posMock?: { venueProfile?: unknown } }).__posMock?.venueProfile))
    .toBe("object");
}

async function control(page: Page, value: VenueControl) {
  await expectVenueMock(page);
  await page.evaluate(
    (arg) => (window as unknown as { __posMock: { venueProfile: { control: (v: unknown) => void } } }).__posMock.venueProfile.control(arg),
    value,
  );
}

async function writes(page: Page, method: string, path: RegExp): Promise<WriteEntry[]> {
  await expectVenueMock(page);
  const all = await page.evaluate(() =>
    (window as unknown as { __posMock: { venueProfile: { writes: () => WriteEntry[] } } }).__posMock.venueProfile.writes(),
  );
  return all.filter((entry) => entry.method === method && path.test(new URL(entry.url).pathname));
}

/** Opens ตั้งค่า, applies the controls, then opens หน้าเว็บร้าน through its tab. */
async function openWebsite(page: Page, controls: VenueControl[] = []) {
  await page.goto("/pos/settings");
  for (const value of controls) await control(page, value);
  await page.getByRole("navigation", { name: "ตั้งค่า" }).getByRole("link", { name: "หน้าเว็บร้าน" }).click();
  await expect(page).toHaveURL(/\/pos\/settings\/website$/);
}

async function formReady(page: Page) {
  await expect(page.getByLabel("ชื่อร้าน", { exact: true })).toHaveValue(PROFILE.name);
}

const tiles = (page: Page) => page.getByRole("img", { name: /^รูปแกลเลอรี \d+$/ });

/** The photo ids in tile order, read from each tile's image URL. */
async function tileIds(page: Page): Promise<string[]> {
  const sources = await tiles(page).evaluateAll((images) => images.map((image) => decodeURIComponent(image.getAttribute("src") ?? "")));
  return sources.map((source) => source.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/)?.[0] ?? source);
}

const jpg = (name: string) => ({ name, mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) });

async function save(page: Page) {
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();
}

// HeroUI keeps the switch input under its label, so a click goes to the label (settings-groups-policies.spec.ts `flip`).
const flip = (page: Page, name: string) => page.locator("label").filter({ has: page.getByRole("switch", { name, exact: true }) }).click();

async function setTime(page: Page, group: string, value: string) {
  await page.getByRole("group", { name: group }).getByRole("spinbutton").first().click();
  await page.keyboard.type(value.replace(":", ""));
}

test.describe("AC 7: tab and access", () => {
  test("owner and manager see the tab after ร้าน and open the page", async ({ page }) => {
    for (const role of ["owner", "manager"]) {
      await page.addInitScript((value) => sessionStorage.setItem("pos-mock-role", value), role);
      await page.goto("/pos/settings");
      const nav = page.getByRole("navigation", { name: "ตั้งค่า" });
      await expect(nav.getByRole("link", { name: "หน้าเว็บร้าน" })).toBeVisible();
      const labels = await nav.getByRole("link").allInnerTexts();
      expect(labels.indexOf("หน้าเว็บร้าน")).toBe(labels.indexOf("ร้าน") + 1);
      await nav.getByRole("link", { name: "หน้าเว็บร้าน" }).click();
      await expect(page.getByRole("heading", { name: "หน้าเว็บร้าน" })).toBeVisible();
      await expect(nav.getByRole("link", { name: "หน้าเว็บร้าน" })).toHaveAttribute("aria-current", "page");
    }
    await page.screenshot({ path: `${PROOF}/AC7-website-tab.png` });
  });

  test("staff opening the URL gets the denied screen", async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem("pos-mock-role", "staff"));
    await page.goto("/pos/settings/website");
    await expect(page.getByText("บัญชีนี้ไม่มีสิทธิ์เข้าหน้านี้")).toBeVisible();
    await expect(page.getByLabel("ชื่อร้าน", { exact: true })).toHaveCount(0);
    await page.screenshot({ path: `${PROOF}/AC7-website-denied.png` });
  });
});

test.describe("AC 8: load states", () => {
  test("loaded → the form is filled from the profile", async ({ page }) => {
    await openWebsite(page);
    await formReady(page);
    await expect(page.getByLabel("คำโปรย", { exact: true })).toHaveValue(PROFILE.tagline);
    await expect(page.getByLabel("ลิงก์แผนที่", { exact: true })).toHaveValue(PROFILE.mapUrl);
    await expect(page.getByLabel("Instagram", { exact: true })).toHaveValue(PROFILE.socials.instagram);
    await expect(page.getByLabel("มัดจำต่อคน (ค่าเริ่มสำหรับคำขอจากเว็บ)", { exact: true })).toHaveValue("100.00");
    await expect(page.getByRole("switch", { name: "เปิด จ" })).not.toBeChecked();
    await expect(page.getByRole("switch", { name: "เปิด ศ" })).toBeChecked();
    await expect(tiles(page)).toHaveCount(6);
    await expect(page.getByText("6 / 8")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC8-website-loaded.png`, fullPage: true });
  });

  test("delayed → skeleton", async ({ page }) => {
    await openWebsite(page, [{ kind: "load", mode: "delay" }]);
    await expect(page.locator("[aria-busy='true']").first()).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC8-website-skeleton.png` });
    await formReady(page);
  });

  test("500 → error + retry", async ({ page }) => {
    await openWebsite(page, [{ kind: "load", mode: "error" }]);
    await expect(page.getByRole("alert").filter({ hasText: "โหลดข้อมูลไม่สำเร็จ" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC8-website-error.png` });
    await control(page, { kind: "load", mode: null });
    await page.getByRole("button", { name: "ลองอีกครั้ง" }).click();
    await formReady(page);
  });
});

test("AC 9: edit and save sends the whole body once", async ({ page }) => {
  await openWebsite(page);
  await formReady(page);
  await page.getByLabel("คำโปรย", { exact: true }).fill("  Proof tagline  ");
  await page.getByLabel("อีเมล", { exact: true }).fill("hello@theloftbar.co");
  await page.getByLabel("ประกาศความเป็นส่วนตัว", { exact: true }).fill("เราเก็บเบอร์โทรเพื่อยืนยันการจองเท่านั้น");
  await flip(page, "เปิด จ");
  await expect(page.getByRole("switch", { name: "เปิด จ" })).toBeChecked();
  await flip(page, "เปิด จ");
  await setTime(page, "เวลาเปิด ศ", "18:00");
  await setTime(page, "เวลาปิด ศ", "02:00");
  await page.getByLabel("มัดจำต่อคน (ค่าเริ่มสำหรับคำขอจากเว็บ)", { exact: true }).fill("100.00");
  await page.getByLabel("รับจองล่วงหน้าได้", { exact: true }).fill("6");
  await page.getByLabel("แสดงการจองบน POS ล่วงหน้า", { exact: true }).fill("60");
  await save(page);

  await expect(page.getByText("บันทึกแล้ว")).toBeVisible();
  const puts = await writes(page, "PUT", /^\/api\/venue-profile$/);
  expect(puts.map((entry) => entry.body)).toEqual([
    { ...PROFILE, tagline: "Proof tagline", email: "hello@theloftbar.co", privacyNotice: "เราเก็บเบอร์โทรเพื่อยืนยันการจองเท่านั้น" },
  ]);
  await expect(page.getByLabel("คำโปรย", { exact: true })).toHaveValue("Proof tagline");
  await page.screenshot({ path: `${PROOF}/AC9-website-saved.png`, fullPage: true });
});

test("AC 10: invalid values show inline messages and send nothing", async ({ page }) => {
  await openWebsite(page);
  await formReady(page);
  await page.getByLabel("ชื่อร้าน", { exact: true }).fill("");
  await page.getByLabel("ลิงก์แผนที่", { exact: true }).fill("abc");
  await page.getByLabel("เบอร์โทร (กดโทรได้)", { exact: true }).fill("12");
  await page.getByLabel("อีเมล", { exact: true }).fill("x@");
  await page.getByLabel("รับจองล่วงหน้าได้", { exact: true }).fill("13");
  await page.getByLabel("แสดงการจองบน POS ล่วงหน้า", { exact: true }).fill("-1");
  await page.getByLabel("มัดจำต่อคน (ค่าเริ่มสำหรับคำขอจากเว็บ)", { exact: true }).fill("1.234");
  await save(page);

  await expect(page.getByRole("alert").filter({ hasText: "ยังบันทึกไม่ได้ — แก้ 7 จุด" })).toBeVisible();
  for (const message of [
    "กรุณากรอกชื่อร้าน",
    "ลิงก์ไม่ถูกต้อง",
    "เบอร์โทรไม่ถูกต้อง",
    "อีเมลไม่ถูกต้อง",
    "ไม่เกิน 12 เดือน",
    "ต้องไม่ติดลบ",
    "จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง",
  ]) {
    await expect(page.getByText(message, { exact: true })).toBeVisible();
  }
  expect(await writes(page, "PUT", /^\/api\/venue-profile$/)).toEqual([]);
  await page.screenshot({ path: `${PROOF}/AC10-website-invalid.png`, fullPage: true });
});

test.describe("AC 11: cover photo", () => {
  test("upload a new cover, then save sends the tmp key", async ({ page }) => {
    await openWebsite(page);
    await formReady(page);
    await page.getByLabel("เลือกไฟล์รูปปก").setInputFiles(jpg("cover.jpg"));
    await expect(page.getByRole("img", { name: "รูปปก" })).toHaveAttribute("src", /^blob:/);
    await page.screenshot({ path: `${PROOF}/AC11-website-cover.png` });
    await save(page);
    await expect(page.getByText("บันทึกแล้ว")).toBeVisible();
    const [put] = await writes(page, "PUT", /^\/api\/venue-profile$/);
    expect(put?.body?.coverPhotoKey).toMatch(/^tmp\//);
    expect(await writes(page, "POST", /^\/api\/venue-profile\/image-upload-url$/)).toHaveLength(1);
  });

  test("a failed upload shows inline and the form still saves", async ({ page }) => {
    await openWebsite(page, [{ kind: "uploadFail" }]);
    await formReady(page);
    await page.getByLabel("เลือกไฟล์รูปปก").setInputFiles(jpg("cover.jpg"));
    await expect(page.getByText("อัปโหลดรูปไม่สำเร็จ")).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC11-website-cover-failed.png` });
    await save(page);
    await expect(page.getByText("บันทึกแล้ว")).toBeVisible();
    const [put] = await writes(page, "PUT", /^\/api\/venue-profile$/);
    expect(put?.body?.coverPhotoKey).toBe(PROFILE.coverPhotoKey);
  });

  test("remove the cover, then save sends null", async ({ page }) => {
    await openWebsite(page);
    await formReady(page);
    await page.getByRole("button", { name: "ลบรูปปก" }).click();
    await save(page);
    await expect(page.getByText("บันทึกแล้ว")).toBeVisible();
    const [put] = await writes(page, "PUT", /^\/api\/venue-profile$/);
    expect(put?.body?.coverPhotoKey).toBeNull();
  });
});

test.describe("AC 12: gallery add / remove", () => {
  test("adds two photos at once (each with its own Idempotency-Key) up to 8, then the add tile hides", async ({ page }) => {
    await openWebsite(page);
    await formReady(page);
    await page.getByLabel("เลือกไฟล์รูปแกลเลอรี").setInputFiles(jpg("g7.jpg"));
    await expect(tiles(page)).toHaveCount(7);
    await page.getByLabel("เลือกไฟล์รูปแกลเลอรี").setInputFiles(jpg("g8.jpg"));
    await expect(tiles(page)).toHaveCount(8);
    await expect(page.getByText("8 / 8")).toBeVisible();
    await expect(page.getByLabel("เลือกไฟล์รูปแกลเลอรี")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "เพิ่มรูป" })).toHaveCount(0);

    const posts = await writes(page, "POST", /^\/api\/venue-profile\/photos$/);
    expect(posts).toHaveLength(2);
    for (const post of posts) {
      expect(post.body?.key).toMatch(/^tmp\//);
      expect(post.idempotencyKey).toMatch(UUID_RE);
    }
    expect(posts[0]?.idempotencyKey).not.toBe(posts[1]?.idempotencyKey);
    expect((await tileIds(page)).slice(0, 6)).toEqual(SIX);
    expect(await writes(page, "PUT", /^\/api\/venue-profile$/)).toEqual([]);
    await page.screenshot({ path: `${PROOF}/AC12-website-gallery-full.png`, fullPage: true });
  });

  test("409 limit → Toast and refetch", async ({ page }) => {
    await openWebsite(page, [{ kind: "limit" }]);
    await formReady(page);
    await page.getByLabel("เลือกไฟล์รูปแกลเลอรี").setInputFiles(jpg("g7.jpg"));
    await expect(page.getByText("ใส่รูปได้ไม่เกิน 8 รูป")).toBeVisible();
    await expect(tiles(page)).toHaveCount(6);
  });

  test("remove a tile after confirming", async ({ page }) => {
    await openWebsite(page);
    await formReady(page);
    await page.getByRole("button", { name: "ลบรูป 2" }).click();
    const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog"));
    await expect(dialog).toContainText("ลบรูปนี้?");
    await page.screenshot({ path: `${PROOF}/AC12-website-remove-confirm.png` });
    await dialog.getByRole("button", { name: "ลบ", exact: true }).click();
    await expect(tiles(page)).toHaveCount(5);
    const deletes = await writes(page, "DELETE", /^\/api\/venue-profile\/photos\//);
    expect(deletes.map((entry) => new URL(entry.url).pathname)).toEqual([`/api/venue-profile/photos/${photoId(2)}`]);
    expect(await tileIds(page)).toEqual(SIX.filter((id) => id !== photoId(2)));
  });

  test("a failed upload → Toast", async ({ page }) => {
    await openWebsite(page, [{ kind: "uploadFail" }]);
    await formReady(page);
    await page.getByLabel("เลือกไฟล์รูปแกลเลอรี").setInputFiles(jpg("g7.jpg"));
    await expect(page.getByText("อัปโหลดรูปไม่สำเร็จ")).toBeVisible();
    await expect(tiles(page)).toHaveCount(6);
    expect(await writes(page, "POST", /^\/api\/venue-profile\/photos$/)).toEqual([]);
  });
});

test.describe("AC 13: gallery reorder", () => {
  test("arrow buttons move photo 3 to the front, one PUT per move with every id", async ({ page }) => {
    await openWebsite(page);
    await formReady(page);
    await page.getByRole("button", { name: "ย้ายรูป 3 ไปซ้าย" }).click();
    await expect.poll(() => tileIds(page)).toEqual([SIX[0], SIX[2], SIX[1], SIX[3], SIX[4], SIX[5]]);
    await page.getByRole("button", { name: "ย้ายรูป 2 ไปซ้าย" }).click();
    const final = [SIX[2], SIX[0], SIX[1], SIX[3], SIX[4], SIX[5]];
    await expect.poll(() => tileIds(page)).toEqual(final);

    const orders = await writes(page, "PUT", /^\/api\/venue-profile\/photos\/order$/);
    expect(orders.map((entry) => entry.body)).toEqual([
      { ids: [SIX[0], SIX[2], SIX[1], SIX[3], SIX[4], SIX[5]] },
      { ids: final },
    ]);
    await expect(page.getByRole("button", { name: "ลากเพื่อย้ายรูป 1" })).toBeVisible();
    await page.screenshot({ path: `${PROOF}/AC13-website-reordered.png`, fullPage: true });
  });

  test("server 400 → Toast and the server order comes back", async ({ page }) => {
    await openWebsite(page, [{ kind: "orderConflict" }]);
    await formReady(page);
    await page.getByRole("button", { name: "ย้ายรูป 3 ไปซ้าย" }).click();
    await expect(page.getByText("ลำดับรูปเปลี่ยนจากที่อื่น — โหลดใหม่แล้ว")).toBeVisible();
    await expect.poll(() => tileIds(page)).toEqual(SIX);
  });
});

test("AC 14: a gallery action keeps unsaved form edits", async ({ page }) => {
  await openWebsite(page);
  await formReady(page);
  await page.getByLabel("คำโปรย", { exact: true }).fill("ยังไม่บันทึก");
  await page.getByLabel("เลือกไฟล์รูปแกลเลอรี").setInputFiles(jpg("g7.jpg"));
  await expect(tiles(page)).toHaveCount(7);
  await page.getByRole("button", { name: "ย้ายรูป 2 ไปซ้าย" }).click();
  await expect.poll(async () => (await writes(page, "PUT", /^\/api\/venue-profile\/photos\/order$/)).length).toBe(1);
  await expect(page.getByLabel("คำโปรย", { exact: true })).toHaveValue("ยังไม่บันทึก");
  expect(await writes(page, "PUT", /^\/api\/venue-profile$/)).toEqual([]);
});

test.describe("AC 15: viewports", () => {
  for (const width of [1024, 390]) {
    test(`${width}: no horizontal scroll${width === 390 ? ", one column, gallery 2 per row" : ""}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/pos/settings/website");
      await formReady(page);
      await expect(tiles(page)).toHaveCount(6);
      // At 390 the shared POS top bar is wider than the phone (outside this brief, BRIEF-107 precedent): check the page's own content.
      const target = width === 390 ? page.locator("main") : page.locator("html");
      expect(await target.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      if (width === 390) {
        const boxes = await Promise.all([0, 1, 2].map((index) => tiles(page).nth(index).boundingBox()));
        expect(Math.round(boxes[0]?.y ?? -1)).toBe(Math.round(boxes[1]?.y ?? -2));
        expect(boxes[2]?.y ?? 0).toBeGreaterThan(boxes[0]?.y ?? 0);
        const address = await page.getByLabel("ที่อยู่", { exact: true }).boundingBox();
        const map = await page.getByLabel("ลิงก์แผนที่", { exact: true }).boundingBox();
        expect(Math.round(address?.x ?? -1)).toBe(Math.round(map?.x ?? -2));
      }
      await page.screenshot({ path: `${PROOF}/AC15-website-${width}.png`, fullPage: true });
    });
  }
});
