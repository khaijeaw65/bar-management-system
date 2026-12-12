import {
  AddVenuePhotoSchema,
  CreateImageUploadUrlSchema,
  ReorderVenuePhotosSchema,
  VenueProfileWriteSchema,
  type VenueHoursDay,
  type VenuePhoto,
  type VenueProfile,
} from "@bar/contracts";
import { delay, http, HttpResponse } from "msw";
import { logWrite, mockWrites } from "./inventory";
import { mockBucket } from "./menu";

// BRIEF-112 §6: the board values (CD-20 Screen.dc.html venue template) with 6 gallery photos.
const LOAD_DELAY_MS = 2000;
const GALLERY_LIMIT = 8;
const COVER_KEY = "venue/cover/loft.jpg";

export const venuePhotoId = (n: number) => `c0000000-0000-4000-8000-00000000000${n}`;

type VenueControl =
  | { kind: "load"; mode: "delay" | "error" | null }
  | { kind: "uploadFail" }
  | { kind: "limit" }
  | { kind: "orderConflict" };

interface StoredPhoto {
  id: string;
  key: string;
  sortOrder: number;
}

const day = (open: string, close: string, closed = false): VenueHoursDay => ({ open, close, closed });

function profileSeed(): Omit<VenueProfile, "photos" | "coverPhotoUrl"> {
  return {
    name: "THE LOFT BAR · เดอะ ลอฟท์ บาร์",
    tagline: "บาร์เคาน์เตอร์เล็ก ๆ ในซอยอารีย์",
    aboutText: "เคาน์เตอร์ 12 ที่ + โต๊ะ 6 ตัว · บาร์เทนเดอร์ชงตรงหน้า · ดนตรีสดคืนพฤหัสถึงเสาร์",
    coverPhotoKey: COVER_KEY,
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
}

const photoSeed = (): StoredPhoto[] =>
  [1, 2, 3, 4, 5, 6].map((n) => ({ id: venuePhotoId(n), key: `venue/gallery/${venuePhotoId(n)}.jpg`, sortOrder: n }));

const defaults = () => ({ load: null as "delay" | "error" | null, uploadFail: false, limit: false, orderConflict: false });

let profile = profileSeed();
let photos = photoSeed();
let controls = defaults();

export function resetVenueProfile(): void {
  profile = profileSeed();
  photos = photoSeed();
  controls = defaults();
}

/** e2e handle (window.__posMock.venueProfile): switches and read-back of the shared write log. */
export const venueProfileMockControls = {
  control(value: VenueControl) {
    if (value.kind === "load") controls.load = value.mode;
    if (value.kind === "uploadFail") controls.uploadFail = true;
    if (value.kind === "limit") controls.limit = true;
    if (value.kind === "orderConflict") controls.orderConflict = true;
  },
  writes: () => mockWrites(),
};

// Own helper: importing handlers.ts's json() would make an import cycle (inventory.ts note).
function json(data: unknown, status = 200, code = "", message: string | string[] = "success") {
  return HttpResponse.json({ status, code, message, data }, { status });
}

const invalid = (messages: string[]) => json(null, 400, "VALIDATION_ERROR", messages);
const ordered = () => [...photos].sort((left, right) => left.sortOrder - right.sortOrder);
const present = (photo: StoredPhoto): VenuePhoto => ({ id: photo.id, url: `${mockBucket}${photo.key}`, sortOrder: photo.sortOrder });

function view(): VenueProfile {
  const coverPhotoUrl = profile.coverPhotoKey ? `${mockBucket}${profile.coverPhotoKey}` : null;
  return { ...profile, coverPhotoUrl, photos: ordered().map(present) };
}

/** One-shot switch: true (and cleared) when set. */
function take(name: "limit" | "orderConflict"): boolean {
  const isSet = controls[name];
  controls[name] = false;
  return isSet;
}

// A tile-coloured placeholder so the mock gallery renders in screenshots.
const placeholder = () =>
  new HttpResponse(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#3a3a44"/></svg>`, {
    headers: { "Content-Type": "image/svg+xml" },
  });

export const venueProfileHandlers = [
  http.get(`${mockBucket}venue/*`, placeholder),
  http.get("*/api/venue-profile", async () => {
    if (controls.load === "delay") await delay(LOAD_DELAY_MS);
    if (controls.load === "error") return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
    return json(view());
  }),
  http.put("*/api/venue-profile", async ({ request }) => {
    const body = await request.json();
    logWrite(request, body);
    const parsed = VenueProfileWriteSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const { coverPhotoKey, ...rest } = parsed.data;
    const cover = coverPhotoKey?.startsWith("tmp/") ? `venue/cover/${crypto.randomUUID()}.jpg` : coverPhotoKey;
    profile = { ...rest, coverPhotoKey: cover };
    return json(view());
  }),
  http.post("*/api/venue-profile/image-upload-url", async ({ request }) => {
    const body = await request.json();
    logWrite(request, body);
    const parsed = CreateImageUploadUrlSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    if (controls.uploadFail) return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
    const key = `tmp/${crypto.randomUUID()}.${parsed.data.contentType === "image/png" ? "png" : "jpg"}`;
    return json({ url: mockBucket, fields: { key, "Content-Type": parsed.data.contentType }, key, expiresAt: new Date(Date.now() + 300_000).toISOString() });
  }),
  http.put("*/api/venue-profile/photos/order", async ({ request }) => {
    const body = await request.json();
    logWrite(request, body);
    const parsed = ReorderVenuePhotosSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const ids = parsed.data.ids;
    const isSameSet = ids.length === photos.length && new Set(ids).size === ids.length && photos.every((photo) => ids.includes(photo.id));
    if (take("orderConflict") || !isSameSet) return invalid(["รายการรูปไม่ตรงกับแกลเลอรีปัจจุบัน — โหลดใหม่"]);
    photos = photos.map((photo) => ({ ...photo, sortOrder: ids.indexOf(photo.id) }));
    return json(ordered().map(present));
  }),
  http.post("*/api/venue-profile/photos", async ({ request }) => {
    const body = await request.json();
    logWrite(request, body);
    const parsed = AddVenuePhotoSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    if (take("limit") || photos.length >= GALLERY_LIMIT) return json(null, 409, "VENUE_PHOTO_LIMIT", "ใส่รูปได้ไม่เกิน 8 รูป");
    const id = crypto.randomUUID();
    const added = { id, key: `venue/gallery/${id}.jpg`, sortOrder: Math.max(0, ...photos.map((photo) => photo.sortOrder)) + 1 };
    photos = [...photos, added];
    return json(present(added), 201);
  }),
  http.delete("*/api/venue-profile/photos/:id", ({ request, params }) => {
    logWrite(request, null);
    const found = photos.find((photo) => photo.id === params.id);
    if (!found) return json(null, 404, "NOT_FOUND", "ไม่พบรูป");
    photos = photos.filter((photo) => photo.id !== found.id);
    return json({ id: found.id });
  }),
];
