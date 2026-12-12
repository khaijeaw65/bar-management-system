import {
  CreateEventCategorySchema,
  CreateImageUploadUrlSchema,
  EventWriteSchema,
  UpdateEventCategorySchema,
  type Event,
  type EventCategory,
  type EventWrite,
} from "@bar/contracts";
import { delay, http, HttpResponse } from "msw";
import { logWrite, mockWrites } from "./inventory";
import { mockBucket } from "./menu";

// BRIEF-111 §6: events and categories as the E① API serves them (events.controller.ts, event.service.ts).
const categoryId = (n: number) => `e0000000-0000-4000-8000-00000000000${n}`;
const eventId = (n: number) => `e1000000-0000-4000-8000-00000000000${n}`;

const LIST_DELAY_MS = 3000;
// ส. 19 ธ.ค. 2569 19:00 – 02:00: the night the bar is booked whole (PS4).
const WHOLE_BAR = { startsAt: Date.parse("2026-12-19T19:00:00+07:00"), endsAt: Date.parse("2026-12-20T02:00:00+07:00") };
const STAMP = "2026-12-01T03:00:00.000Z";

export function categorySeed(): EventCategory[] {
  return ["ดนตรีสด", "DJ", "ธีมไนท์", "ดูบอล", "ฮาโลวีน"].map((name, index) => ({
    id: categoryId(index + 1),
    name,
    sortOrder: index,
    isActive: name !== "ฮาโลวีน",
  }));
}

interface SeedRow {
  n: number;
  title: string;
  kind: Event["kind"];
  category: number | null;
  start: string;
  end: string;
  status?: Event["status"];
  fee?: string;
  poster?: boolean;
}

const SEED: SeedRow[] = [
  { n: 1, title: "Acoustic Thursday — Fon & Pete", kind: "open", category: 1, start: "2026-12-10T21:00", end: "2026-12-11T01:00", fee: "2500.00", poster: true },
  { n: 2, title: "Vinyl Night vol.3", kind: "ticketed", category: 2, start: "2026-12-12T20:00", end: "2026-12-13T01:00", poster: true },
  { n: 3, title: "ดูบอลคืนดึก", kind: "open", category: 4, start: "2026-12-16T02:45", end: "2026-12-16T05:00" },
  { n: 4, title: "งานวันเกิดคุณจี (เหมาร้าน)", kind: "private", category: null, start: "2026-12-19T19:00", end: "2026-12-20T02:00" },
  { n: 5, title: "Vinyl Night vol.4", kind: "ticketed", category: 2, start: "2026-12-19T20:00", end: "2026-12-20T01:00", status: "draft", poster: true },
  { n: 6, title: "Live jazz — Somchai Trio", kind: "open", category: 1, start: "2026-12-04T21:00", end: "2026-12-05T02:00", fee: "3000.00", poster: true },
  { n: 7, title: "Halloween Night", kind: "open", category: 5, start: "2026-11-29T21:00", end: "2026-11-30T02:00" },
  { n: 8, title: "งานเลี้ยงบริษัท (เหมาร้าน)", kind: "private", category: null, start: "2026-12-06T19:00", end: "2026-12-06T23:00", status: "cancelled" },
];

const bangkok = (local: string) => new Date(`${local}:00+07:00`).toISOString();
const posterUrlOf = (key: string | null) => (key ? `${mockBucket}${key}` : null);

export function eventSeed(): Event[] {
  const categories = categorySeed();
  return SEED.map((row) => {
    const id = eventId(row.n);
    const posterKey = row.poster ? `events/${id}/poster.jpg` : null;
    const category = row.category === null ? null : categoryId(row.category);
    return {
      id,
      kind: row.kind,
      categoryId: category,
      categoryName: categories.find((entry) => entry.id === category)?.name ?? null,
      title: row.title,
      posterKey,
      posterUrl: posterUrlOf(posterKey),
      description: null,
      startsAt: bangkok(row.start),
      endsAt: bangkok(row.end),
      performer: null,
      performerFee: row.fee ?? null,
      status: row.status ?? "published",
      createdAt: STAMP,
      updatedAt: STAMP,
    };
  });
}

// ---------- state (rebuilt by resetEvents) ----------

let events: Event[] | null = null;
let categories: EventCategory[] | null = null;
const createdByKey = new Map<string, Event>();

const eventState = () => (events ??= eventSeed());
const categoryState = () => (categories ??= categorySeed());

export type EventsControl =
  | { kind: "listMode"; mode: "delay" | "error" | "empty" | "noDrafts" | null }
  | { kind: "refusePublish" }
  | { kind: "refuseUpdate" }
  | { kind: "uploadFail" };

const defaults = () => ({
  listMode: null as "delay" | "error" | "empty" | "noDrafts" | null,
  refusePublish: false,
  refuseUpdate: false,
  uploadFail: false,
});
let controls = defaults();

export function resetEvents(): void {
  events = null;
  categories = null;
  createdByKey.clear();
  controls = defaults();
}

/** e2e handle (window.__posMock.events): switches and read-back of the shared write log. */
export const eventsMockControls = {
  control(value: EventsControl) {
    if (value.kind === "listMode") controls.listMode = value.mode;
    else controls[value.kind] = true;
  },
  writes: () => mockWrites(),
};

// ---------- helpers ----------

// Own helper: importing handlers.ts's json() would make an import cycle (inventory.ts note).
function json(data: unknown, status = 200, code = "", message: string | string[] = "success") {
  return HttpResponse.json({ status, code, message, data }, { status });
}

const invalid = (message: string | string[]) => json(null, 400, "VALIDATION_ERROR", message);
const conflict = () => json(null, 409, "RESERVATION_CONFLICT", "คืนนั้นมีการเหมาร้านแล้ว — ขายตั๋วไม่ได้");
const notEditable = () => json(null, 409, "INVALID_STATE_TRANSITION", "แก้ไขหรือเผยแพร่อีเวนต์นี้ไม่ได้");
const notFound = () => json(null, 404, "NOT_FOUND", "ไม่พบอีเวนต์");
const nameTaken = () => json(null, 409, "EVENT_CATEGORY_NAME_TAKEN", "มีหมวดชื่อนี้แล้ว");

/** One-shot switches: true (and cleared) when set. */
function take(key: "refusePublish" | "refuseUpdate"): boolean {
  const set = controls[key];
  controls[key] = false;
  return set;
}

function hitsWholeBar(event: { kind: string; startsAt: string; endsAt: string }): boolean {
  return event.kind === "ticketed" && Date.parse(event.startsAt) < WHOLE_BAR.endsAt && Date.parse(event.endsAt) > WHOLE_BAR.startsAt;
}

function categoryRefused(wanted: string | null, stored: string | null): boolean {
  if (wanted === null || wanted === stored) return false;
  return !categoryState().some((entry) => entry.id === wanted && entry.isActive);
}

/** As the API's LEFT JOIN: the name follows a rename and stays for a deactivated category. */
function view(event: Event): Event {
  return { ...event, categoryName: categoryState().find((entry) => entry.id === event.categoryId)?.name ?? null };
}

function fieldsFrom(input: EventWrite, posterKey: string | null) {
  return {
    ...input,
    posterKey,
    posterUrl: posterUrlOf(posterKey),
    startsAt: new Date(input.startsAt).toISOString(),
    endsAt: new Date(input.endsAt).toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function store(next: Event): Event {
  events = eventState().some((entry) => entry.id === next.id)
    ? eventState().map((entry) => (entry.id === next.id ? next : entry))
    : [...eventState(), next];
  return view(next);
}

const ownPoster = (id: string) => `events/${id}/${crypto.randomUUID()}.jpg`;

function create(input: EventWrite, key: string | null) {
  const replay = key ? createdByKey.get(key) : undefined;
  if (replay) return json(view(replay), 201);
  if (categoryRefused(input.categoryId, null)) return invalid("ไม่พบหมวดอีเวนต์ หรือหมวดนี้ปิดใช้แล้ว");
  if (input.posterKey && !input.posterKey.startsWith("tmp/")) return invalid("รูปไม่ถูกต้อง อัปโหลดรูปใหม่อีกครั้ง");
  if (hitsWholeBar(input)) return conflict();
  const id = crypto.randomUUID();
  const fields = fieldsFrom(input, input.posterKey ? ownPoster(id) : null);
  const created: Event = { ...fields, id, categoryName: null, status: "draft", createdAt: fields.updatedAt };
  if (key) createdByKey.set(key, created);
  return json(store(created), 201);
}

function update(id: string, input: EventWrite) {
  if (take("refuseUpdate")) return notEditable();
  const found = eventState().find((entry) => entry.id === id);
  if (!found) return notFound();
  if (found.kind === "private" || found.status === "cancelled") return notEditable();
  if (found.status === "published" && found.kind !== input.kind) {
    return json(null, 409, "INVALID_STATE_TRANSITION", "เปลี่ยนประเภทของอีเวนต์ที่เผยแพร่แล้วไม่ได้");
  }
  if (categoryRefused(input.categoryId, found.categoryId)) return invalid("ไม่พบหมวดอีเวนต์ หรือหมวดนี้ปิดใช้แล้ว");
  const uploaded = input.posterKey?.startsWith("tmp/") ?? false;
  if (input.posterKey && !uploaded && input.posterKey !== found.posterKey) return invalid("รูปไม่ถูกต้อง อัปโหลดรูปใหม่อีกครั้ง");
  if (hitsWholeBar(input)) return conflict();
  return json(store({ ...found, ...fieldsFrom(input, uploaded ? ownPoster(id) : input.posterKey) }));
}

function publish(id: string) {
  if (take("refusePublish")) return conflict();
  const found = eventState().find((entry) => entry.id === id);
  if (!found) return notFound();
  if (found.kind === "private" || found.status === "cancelled") return notEditable();
  if (found.status !== "published" && hitsWholeBar(found)) return conflict();
  return json(store({ ...found, status: "published" }));
}

const sortedCategories = () =>
  [...categoryState()].sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name, "th"));

function clashes(name: string, selfId: string | null): boolean {
  const wanted = name.trim().toLowerCase();
  return categoryState().some((entry) => entry.id !== selfId && entry.isActive && entry.name.trim().toLowerCase() === wanted);
}

// ---------- handlers ----------

export const eventsHandlers = [
  http.get("*/api/events", async () => {
    const mode = controls.listMode;
    if (mode === "delay") await delay(LIST_DELAY_MS);
    if (mode === "error") return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
    if (mode === "empty") return json([]);
    const rows = eventState()
      .filter((entry) => mode !== "noDrafts" || entry.status !== "draft")
      .sort((left, right) => Date.parse(right.startsAt) - Date.parse(left.startsAt));
    return json(rows.map(view));
  }),
  http.post("*/api/events", async ({ request }) => {
    const body = await request.json();
    logWrite(request, body);
    const parsed = EventWriteSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    return create(parsed.data, request.headers.get("idempotency-key"));
  }),
  http.patch("*/api/events/:id", async ({ request, params }) => {
    const body = await request.json();
    logWrite(request, body);
    const parsed = EventWriteSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    return update(String(params.id), parsed.data);
  }),
  http.post("*/api/events/:id/publish", ({ request, params }) => {
    logWrite(request, null);
    return publish(String(params.id));
  }),
  http.get("*/api/event-categories", () => json(sortedCategories())),
  http.post("*/api/event-categories", async ({ request }) => {
    const body = await request.json();
    logWrite(request, body);
    const parsed = CreateEventCategorySchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    if (clashes(parsed.data.name, null)) return nameTaken();
    const sortOrder = Math.max(-1, ...categoryState().map((entry) => entry.sortOrder)) + 1;
    const created: EventCategory = { id: crypto.randomUUID(), name: parsed.data.name, sortOrder, isActive: true };
    categories = [...categoryState(), created];
    return json(created, 201);
  }),
  http.patch("*/api/event-categories/:id", async ({ request, params }) => {
    const body = await request.json();
    logWrite(request, body);
    const parsed = UpdateEventCategorySchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const found = categoryState().find((entry) => entry.id === params.id);
    if (!found) return json(null, 404, "NOT_FOUND", "ไม่พบหมวดอีเวนต์");
    const next: EventCategory = { ...found, ...parsed.data };
    if (next.isActive && clashes(next.name, next.id)) return nameTaken();
    categories = categoryState().map((entry) => (entry.id === next.id ? next : entry));
    return json(next);
  }),
  http.post("*/api/venue-profile/image-upload-url", async ({ request }) => {
    const body = await request.json();
    logWrite(request, body);
    if (controls.uploadFail) return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
    const parsed = CreateImageUploadUrlSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const { contentType } = parsed.data;
    const key = `tmp/${crypto.randomUUID()}.${contentType === "image/png" ? "png" : "jpg"}`;
    return json({ url: mockBucket, fields: { key, "Content-Type": contentType }, key, expiresAt: new Date(Date.now() + 600_000).toISOString() });
  }),
];
