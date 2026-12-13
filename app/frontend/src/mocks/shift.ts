import {
  OpenShiftBodySchema,
  RestockChecklistBodySchema,
  ReviewShiftBodySchema,
  type CurrentShift,
  type HandConfirmedItem,
  type ShiftListItem,
} from "@bar/contracts";
import { delay, http, HttpResponse } from "msw";
import { businessToday } from "@/lib/utils/business-date";
import { logWrite, mockWrites } from "./inventory";
import {
  CONFLICT_DETAILS,
  fixtureCurrent,
  fixtureInventory,
  freshCurrent,
  historyDetail,
  historyFixture,
  type ShiftMockKind,
} from "./shift-fixture";

// BRIEF-130 P-5: the S① / S② shift API on the mocks. Controls live in sessionStorage (read per request) so a spec
// sets them before the page loads; a reload restarts the worker and rebuilds the shift from them.
const SHIFT_STORAGE = "pos-mock-shift";
const VENUE_STORAGE = "pos-mock-venue";
const DELAY_MS = 1500;
const NO_SHIFT = "ไม่มีกะที่เปิดอยู่";

interface ShiftControl {
  kind: ShiftMockKind;
}

function readKinds(): Set<ShiftMockKind> {
  const stored = typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(SHIFT_STORAGE);
  if (stored === null) return new Set();
  return new Set((JSON.parse(stored) as ShiftControl[]).map((entry) => entry.kind));
}

/** undefined = not built yet; null = no open shift. */
let live: CurrentShift | null | undefined;

function liveShift(): CurrentShift | null {
  if (live !== undefined) return live;
  const kinds = readKinds();
  live = kinds.has("state-open") ? fixtureCurrent(kinds) : null;
  return live;
}

function json(data: unknown, status = 200, code = "", message = "success") {
  return HttpResponse.json({ status, code, message, data }, { status });
}

const noShift = () => json(null, 409, "NO_OPEN_SHIFT", NO_SHIFT);
const failed = () => json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");

/** A write that finds the shift closed elsewhere: the mock shift is gone from now on. */
function closedElsewhere() {
  live = null;
  return noShift();
}

async function pause(): Promise<void> {
  if (readKinds().has("delay")) await delay(DELAY_MS);
}

function withSummary(current: CurrentShift, handConfirmed: HandConfirmedItem[]): CurrentShift {
  const manualUnchecked = handConfirmed.filter((row) => row.checked === null).length;
  return { ...current, handConfirmed, summary: { ...current.summary, manualUnchecked } };
}

function setCheck(paymentId: string, checked: HandConfirmedItem["checked"]) {
  const current = liveShift();
  if (current === null) return noShift();
  const row = current.handConfirmed.find((item) => item.paymentId === paymentId);
  if (!row) return json(null, 404, "NOT_FOUND", "ไม่พบรายการโอนนี้ในกะ");
  const next = { ...row, checked };
  live = withSummary(current, current.handConfirmed.map((item) => (item.paymentId === paymentId ? next : item)));
  return json(next);
}

function open(note: string | undefined) {
  const kinds = readKinds();
  if (kinds.has("openError")) return failed();
  if (kinds.has("openConflict") || liveShift() !== null) {
    live = fixtureCurrent(kinds);
    return json({ details: CONFLICT_DETAILS }, 409, "SHIFT_ALREADY_OPEN", "มีกะเปิดอยู่แล้ว");
  }
  const now = new Date().toISOString();
  const shift = {
    ...fixtureCurrent(kinds).shift,
    businessDate: businessToday(new Date(), "06:00"),
    windowStart: now,
    openedAt: now,
    note: note ?? null,
  };
  live = freshCurrent(shift);
  return json(shift, 201);
}

function close() {
  const kinds = readKinds();
  if (kinds.has("closeError")) return failed();
  if (kinds.has("closeNoShift")) return closedElsewhere();
  const current = liveShift();
  if (current === null) return noShift();
  live = null;
  const closedAt = new Date().toISOString();
  return json({
    shift: { ...current.shift, status: "closed", closedAt, closedByName: "Beam" },
    summary: current.summary,
    handConfirmed: current.handConfirmed,
    openTabCount: current.openTabs.length,
  });
}

async function readBody(request: Request): Promise<unknown> {
  const text = await request.text();
  const body: unknown = text === "" ? null : JSON.parse(text);
  logWrite(request, body);
  return body;
}

export function resetShiftMock(): void {
  live = undefined;
  history = undefined;
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.removeItem(SHIFT_STORAGE);
  sessionStorage.removeItem(VENUE_STORAGE);
}

/** P-5 venue flag for GET /venue (default off, so the rail stays as other specs expect). */
export function mockShiftCloseEnabled(): boolean {
  const stored = typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(VENUE_STORAGE);
  return stored === null ? false : (JSON.parse(stored) as { shiftCloseEnabled: boolean }).shiftCloseEnabled;
}

export const shiftMockControls = {
  control(value: ShiftControl) {
    const isState = value.kind === "state-none" || value.kind === "state-open";
    const kept = [...readKinds()].filter((kind) => kind !== value.kind && !(isState && kind.startsWith("state-")));
    sessionStorage.setItem(SHIFT_STORAGE, JSON.stringify([...kept.map((kind) => ({ kind })), value]));
    live = undefined;
    history = undefined;
  },
  writes: () => mockWrites(),
};

// ---------- BRIEF-133 P-5: history, closed summary, review ----------

let history: ReturnType<typeof historyFixture> | undefined;

function historyState(): ReturnType<typeof historyFixture> {
  history ??= historyFixture();
  return history;
}

function listShifts(url: URL) {
  const kinds = readKinds();
  if (kinds.has("historyError")) return failed();
  if (kinds.has("historyEmpty")) return json({ items: [] });
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  if (from === null || to === null) return json(null, 400, "VALIDATION_ERROR", "ข้อมูลไม่ถูกต้อง");
  const items = historyState()
    .map((entry) => entry.item)
    .filter((item) => item.businessDate >= from && item.businessDate <= to);
  return json({ items });
}

function shiftDetail(id: string) {
  const kinds = readKinds();
  if (kinds.has("detailError")) return failed();
  const entry = historyState().find((row) => row.item.id === id);
  if (kinds.has("detailNotFound") || !entry) return json(null, 404, "NOT_FOUND", "ไม่พบกะ");
  return json(historyDetail(entry));
}

/** First review wins (S① P-8); the note replaces the shift note when sent. */
function review(id: string, note: string | undefined) {
  const kinds = readKinds();
  if (kinds.has("reviewError")) return failed();
  const entry = historyState().find((row) => row.item.id === id);
  if (!entry) return json(null, 404, "NOT_FOUND", "ไม่พบกะ");
  if (kinds.has("reviewNotClosed") || entry.item.closedAt === null) return json(null, 409, "SHIFT_NOT_CLOSED", "ยังไม่ปิดกะนี้ ตรวจทานไม่ได้");
  if (entry.item.reviewedAt === null) {
    const reviewed: ShiftListItem = { ...entry.item, reviewedAt: new Date().toISOString(), reviewedByName: "เจ้าของร้าน", note: note ?? entry.item.note };
    history = historyState().map((row) => (row.item.id === id ? { ...row, item: reviewed } : row));
  }
  const { shift } = historyDetail(historyState().find((row) => row.item.id === id) ?? entry);
  return json(shift);
}

export const venueFlagMockControls = {
  set(value: { shiftCloseEnabled: boolean }) {
    sessionStorage.setItem(VENUE_STORAGE, JSON.stringify(value));
  },
};

export const shiftHandlers = [
  http.get("*/api/shifts/current", async () => {
    await pause();
    if (readKinds().has("error")) return failed();
    const current = liveShift();
    return current === null ? noShift() : json(current);
  }),
  http.post("*/api/shifts", async ({ request }) => {
    const parsed = OpenShiftBodySchema.safeParse(await readBody(request));
    await pause();
    if (!parsed.success) return json(null, 400, "VALIDATION_ERROR", "ข้อมูลไม่ถูกต้อง");
    return open(parsed.data.note);
  }),
  http.post("*/api/shifts/current/payments/:paymentId/check", async ({ request, params }) => {
    await readBody(request);
    await pause();
    const kinds = readKinds();
    if (kinds.has("tickError")) return failed();
    if (kinds.has("tickNoShift")) return closedElsewhere();
    return setCheck(String(params.paymentId), { byName: "Beam", at: new Date().toISOString(), note: null });
  }),
  http.delete("*/api/shifts/current/payments/:paymentId/check", async ({ request, params }) => {
    logWrite(request, null);
    await pause();
    const kinds = readKinds();
    if (kinds.has("tickError")) return failed();
    if (kinds.has("tickNoShift")) return closedElsewhere();
    return setCheck(String(params.paymentId), null);
  }),
  http.post("*/api/shifts/current/restock-checklist", async ({ request }) => {
    const parsed = RestockChecklistBodySchema.safeParse(await readBody(request));
    await pause();
    const kinds = readKinds();
    if (kinds.has("sendError")) return failed();
    if (kinds.has("sendNoShift")) return closedElsewhere();
    if (liveShift() === null) return noShift();
    if (!parsed.success) return json(null, 400, "VALIDATION_ERROR", parsed.error.issues.map((issue) => issue.message).join(", "));
    return json({ requested: parsed.data.itemIds, alreadyRequested: [] });
  }),
  http.post("*/api/shifts/current/close", async ({ request }) => {
    await readBody(request);
    await pause();
    return close();
  }),
  http.get("*/api/shifts", async ({ request }) => {
    logWrite(request, null);
    await pause();
    return listShifts(new URL(request.url));
  }),
  http.get("*/api/shifts/:id", async ({ params }) => {
    await pause();
    return shiftDetail(String(params.id));
  }),
  http.post("*/api/shifts/:id/review", async ({ request, params }) => {
    const parsed = ReviewShiftBodySchema.safeParse(await readBody(request));
    await pause();
    if (!parsed.success) return json(null, 400, "VALIDATION_ERROR", parsed.error.issues.map((issue) => issue.message).join(", "));
    return review(String(params.id), parsed.data.note);
  }),
  // P-5: while the mock shift is open, ③ reads these items instead of the shared stock seed.
  http.get("*/api/inventory/items", () => {
    if (liveShift() === null) return undefined;
    const kinds = readKinds();
    return kinds.has("inventoryError") ? failed() : json(fixtureInventory(kinds));
  }),
];
