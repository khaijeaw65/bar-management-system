import {
  CreateInventoryItemSchema,
  CreateLossExplanationSchema,
  CreateStockAdjustmentSchema,
  OpenContainerRequestSchema,
  ReplaceRecipeRequestSchema,
  UpdateInventoryItemSchema,
  type ContainerOpenPrevious,
  type InventoryItem,
  type MenuItem,
  type MenuItemRecipes,
  type LossExplanation,
  type StockLossDetail,
  type StockLossOpen,
  type StockLossOverride,
  type StockLossRow,
  type StockListItem,
  type StockStatus,
} from "@bar/contracts";
import { delay, http, HttpResponse } from "msw";
import { toFixedScaled, toScaled } from "@/lib/stock/decimal";
import { compareQty, subtractQty, sumMoney, sumQty, valueOf } from "@/lib/stock/loss";
import { mockRoleCan } from "./permissions";

// BRIEF-099 P-13: every stock / recipe write and the menu POST / PATCH, in arrival order, for e2e read-back.
export interface MockWrite {
  method: string;
  url: string;
  body: unknown;
  idempotencyKey: string | null;
}

let log: MockWrite[] = [];

export function logWrite(request: Request, body: unknown): void {
  log = [...log, { method: request.method, url: request.url, body, idempotencyKey: request.headers.get("idempotency-key") }];
}

export function mockWrites(): MockWrite[] {
  return log;
}

export function resetWrites(): void {
  log = [];
}


// BRIEF-099 §6 mock data: stock items and recipes on the existing mock menu (mocks/handlers.ts menuItems).
export const stockIds = {
  jameson: "a0000000-0000-4000-8000-000000000001",
  gin: "a0000000-0000-4000-8000-000000000002",
  syrup: "a0000000-0000-4000-8000-000000000003",
  lime: "a0000000-0000-4000-8000-000000000004",
  wings: "a0000000-0000-4000-8000-000000000005",
  bulleit: "a0000000-0000-4000-8000-000000000006",
};

const STAMP = "2026-12-01T00:00:00.000Z";

type Seed = Pick<InventoryItem, "id" | "name" | "category" | "unit" | "quantityOnHand"> & Partial<InventoryItem>;

function stock(seed: Seed): InventoryItem {
  return {
    containerName: null,
    containerSize: null,
    lowStockThreshold: null,
    auto86Enabled: seed.category === "A",
    purchaseUnit: null,
    unitsPerPurchase: null,
    averageCost: null,
    isActive: true,
    status: null,
    createdAt: STAMP,
    updatedAt: STAMP,
    ...seed,
  };
}

export const stockSeed: InventoryItem[] = [
  stock({ id: stockIds.gin, name: "Gin", category: "A", unit: "ml", containerName: "ขวด", containerSize: "700.000", quantityOnHand: "0.000", lowStockThreshold: "700.000", averageCost: "1.0000" }),
  stock({ id: stockIds.jameson, name: "Jameson", category: "A", unit: "ml", containerName: "ขวด", containerSize: "700.000", quantityOnHand: "1120.000", lowStockThreshold: "1400.000", averageCost: "1.5000" }),
  stock({ id: stockIds.syrup, name: "Syrup", category: "B", unit: "ml", quantityOnHand: "450.000", lowStockThreshold: "200.000", averageCost: "0.1000" }),
  stock({ id: stockIds.wings, name: "ปีกไก่", category: "A", unit: "piece", quantityOnHand: "40.000", lowStockThreshold: "10.000", averageCost: "15.0000" }),
  stock({ id: stockIds.lime, name: "มะนาว", category: "C", unit: "piece", quantityOnHand: "0.000" }),
  stock({ id: stockIds.bulleit, name: "Bulleit", category: "A", unit: "ml", containerName: "ขวด", containerSize: "700.000", quantityOnHand: "700.000", isActive: false }),
];

// Variant id → lines (quantities at DB scale).
export const recipeSeed: Record<string, Array<{ inventoryItemId: string; quantity: string }>> = {
  "22222222-2222-4222-8222-222222222222": [
    { inventoryItemId: stockIds.jameson, quantity: "45.000" },
    { inventoryItemId: stockIds.syrup, quantity: "20.000" },
    { inventoryItemId: stockIds.lime, quantity: "1.000" },
  ],
  "11111111-1111-4111-8111-111111111111": [{ inventoryItemId: stockIds.bulleit, quantity: "30.000" }],
  "33333333-3333-4333-8333-333333333333": [{ inventoryItemId: stockIds.wings, quantity: "6.000" }],
};

// ---------- open / undo (BRIEF-102 P-11) ----------

type SinceOpen = StockListItem["sinceOpen"];
export type OpenResultKind = "first" | "normal" | "over" | "beyond";

// §6 AC 10 values, measured on a 700 ml container.
const OPEN_RESULTS: Record<OpenResultKind, ContainerOpenPrevious | null> = {
  first: null,
  normal: { used: "630.000", size: "700.000", missing: "70.000", pct: "10.00", overThreshold: false, soldBeyond: false },
  over: { used: "510.000", size: "700.000", missing: "190.000", pct: "27.14", overThreshold: true, soldBeyond: false },
  beyond: { used: "1050.000", size: "700.000", missing: "0.000", pct: "0.00", overThreshold: false, soldBeyond: true },
};

// The server's answers for the 4xx codes a test may ask the open to fail with (container-open.service.ts).
const OPEN_REFUSALS = {
  INVENTORY_ITEM_ARCHIVED: { status: 409, message: "รายการนี้ปิดใช้งานแล้ว" },
  IDEMPOTENCY_KEY_REUSED: { status: 409, message: "รหัสคำขอนี้ใช้กับรายการอื่นแล้ว" },
  VALIDATION_ERROR: { status: 400, message: "รายการนี้ไม่มีขนาดบรรจุ" },
} as const;

export type OpenRefusal = keyof typeof OPEN_REFUSALS;

const UNDO_REFUSALS = {
  409: { code: "UNDO_WINDOW_EXPIRED", message: "เลิกทำไม่ได้แล้ว" },
  403: { code: "FORBIDDEN", message: "เลิกทำได้เฉพาะคนที่กดเปิด" },
} as const;

const sinceOpenSeed = (): Record<string, SinceOpen> => ({ [stockIds.jameson]: { used: "510.000", size: "700.000" } });

// ---------- loss (BRIEF-106 P-9) ----------

// The existing seed items only (Jameson, Gin, Syrup, ปีกไก่), so the BRIEF-099 chip counts hold. Times are relative
// to "now", so every open falls in the default 7-day period. The list is derived from these opens on every read.
const TON = { staffId: "b0000000-0000-4000-8000-000000000001", displayName: "ต้น" };
const BEAM = { staffId: "b0000000-0000-4000-8000-000000000002", displayName: "Beam" };

interface ItemLoss {
  opens: StockLossOpen[];
  overrides: StockLossOverride[];
}

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();

function measured(id: string, hours: number, by: StockLossOpen["openedBy"], values: Pick<StockLossOpen, "size" | "used" | "missing" | "pct">): StockLossOpen {
  const soldBeyond = compareQty(values.used, values.size) > 0;
  const overThreshold = !soldBeyond && Number(values.pct) > 10;
  return { id, openedAt: hoursAgo(hours), openedBy: by, overThreshold, soldBeyond, explanations: [], ...values };
}

const lossSeed = (): Record<string, ItemLoss> => ({
  [stockIds.jameson]: {
    // Newest first, as the API: each open measures the container the next older one opened.
    opens: [
      {
        ...measured("d0000000-0000-4000-8000-000000000003", 20, TON, { size: "700.000", used: "510.000", missing: "190.000", pct: "27.14" }),
        explanations: [
          { id: "e0000000-0000-4000-8000-000000000001", qty: "40.000", reason: "spill", note: "ขวดหล่นตอนเปิด", createdBy: BEAM, createdAt: hoursAgo(10) },
        ],
      },
      measured("d0000000-0000-4000-8000-000000000002", 60, BEAM, { size: "700.000", used: "640.000", missing: "60.000", pct: "8.57" }),
      measured("d0000000-0000-4000-8000-000000000001", 100, TON, { size: "700.000", used: "680.000", missing: "20.000", pct: "2.86" }),
    ],
    overrides: [
      { id: "f0000000-0000-4000-8000-000000000001", menuItemId: "22222222-2222-4222-8222-222222222222", claimedQty: "100.000", status: "unmet", unmetQty: "30.000", createdAt: hoursAgo(30) },
    ],
  },
  [stockIds.gin]: {
    opens: [measured("d0000000-0000-4000-8000-000000000011", 30, TON, { size: "700.000", used: "1050.000", missing: "0.000", pct: "0.00" })],
    overrides: [],
  },
  [stockIds.syrup]: {
    opens: [measured("d0000000-0000-4000-8000-000000000021", 50, BEAM, { size: "750.000", used: "700.000", missing: "50.000", pct: "6.67" })],
    overrides: [],
  },
  [stockIds.wings]: {
    opens: [
      measured("d0000000-0000-4000-8000-000000000032", 40, TON, { size: "20.000", used: "19.000", missing: "1.000", pct: "5.00" }),
      measured("d0000000-0000-4000-8000-000000000031", 80, TON, { size: "20.000", used: "19.000", missing: "1.000", pct: "5.00" }),
    ],
    overrides: [],
  },
});

// ---------- state (rebuilt per test by resetInventory) ----------

type Lines = Array<{ inventoryItemId: string; quantity: string }>;

let items: InventoryItem[] | null = null;
let recipes: Record<string, Lines> | null = null;
const createdByKey = new Map<string, InventoryItem>();
let sinceOpen = sinceOpenSeed();
// open id → its item and what the row showed before, so an undo puts it back.
let opens = new Map<string, { itemId: string; before: SinceOpen }>();
let loss: Record<string, ItemLoss> | null = null;
const explainedByKey = new Map<string, LossExplanation>();
const adjustedByKey = new Map<string, { transactionId: string; quantityOnHand: string }>();

const itemState = () => (items ??= structuredClone(stockSeed));
const recipeState = () => (recipes ??= structuredClone(recipeSeed));
const lossState = () => (loss ??= lossSeed());

export type StockControl =
  | { kind: "listDelay"; ms: number }
  | { kind: "listMode"; mode: "empty" | "error" | null }
  | { kind: "writeDelay"; ms: number }
  | { kind: "failNextItemWrite"; code: "INVENTORY_UNIT_IN_USE" | "INVENTORY_ITEM_ARCHIVED" }
  | { kind: "failRecipePut"; nth: number }
  // BRIEF-102 P-11
  | { kind: "openResult"; value: OpenResultKind }
  | { kind: "failOpenOnce"; value: "network" | OpenRefusal }
  | { kind: "undoFailOnce"; status: 409 | 403 }
  | { kind: "sinceOpen"; item: string; value: StockListItem["sinceOpen"] }
  // BRIEF-106 P-9
  | { kind: "lossMode"; mode: "delay" | "empty" | "error" | null }
  | { kind: "failExplainOnce"; value: "network" }
  | { kind: "failAdjustOnce"; value: "network" }
  | { kind: "adjustRefuse"; code: AdjustRefusal };

const ADJUST_REFUSALS = {
  INVENTORY_ITEM_ARCHIVED: { status: 409, message: "รายการนี้ปิดใช้งานแล้ว" },
  IDEMPOTENCY_KEY_REUSED: { status: 409, message: "รหัสคำขอนี้ใช้กับรายการอื่นแล้ว" },
} as const;

export type AdjustRefusal = keyof typeof ADJUST_REFUSALS;

const LOSS_DELAY_MS = 2000;

const defaults = () => ({
  listDelay: 0,
  listMode: null as "empty" | "error" | null,
  writeDelay: 0,
  failNextItemWrite: null as "INVENTORY_UNIT_IN_USE" | "INVENTORY_ITEM_ARCHIVED" | null,
  failRecipePutAt: null as number | null,
  recipePuts: 0,
  openResult: "first" as OpenResultKind,
  failOpenOnce: null as "network" | OpenRefusal | null,
  undoFailOnce: null as 409 | 403 | null,
  lossMode: null as "delay" | "empty" | "error" | null,
  failExplainOnce: null as "network" | null,
  failAdjustOnce: null as "network" | null,
  adjustRefuse: null as AdjustRefusal | null,
});
let controls = defaults();

export function resetInventory(): void {
  items = null;
  recipes = null;
  createdByKey.clear();
  sinceOpen = sinceOpenSeed();
  opens = new Map();
  loss = null;
  explainedByKey.clear();
  adjustedByKey.clear();
  controls = defaults();
  resetWrites();
}

/** e2e handle (window.__posMock.stock): switches and read-back. */
export const stockMockControls = {
  control(value: StockControl) {
    if (value.kind === "listDelay") controls.listDelay = value.ms;
    if (value.kind === "listMode") controls.listMode = value.mode;
    if (value.kind === "writeDelay") controls.writeDelay = value.ms;
    if (value.kind === "failNextItemWrite") controls.failNextItemWrite = value.code;
    if (value.kind === "failRecipePut") controls.failRecipePutAt = controls.recipePuts + value.nth;
    if (value.kind === "openResult") controls.openResult = value.value;
    if (value.kind === "failOpenOnce") controls.failOpenOnce = value.value;
    if (value.kind === "undoFailOnce") controls.undoFailOnce = value.status;
    if (value.kind === "sinceOpen") sinceOpen = { ...sinceOpen, [value.item]: value.value };
    if (value.kind === "lossMode") controls.lossMode = value.mode;
    if (value.kind === "failExplainOnce") controls.failExplainOnce = value.value;
    if (value.kind === "failAdjustOnce") controls.failAdjustOnce = value.value;
    if (value.kind === "adjustRefuse") controls.adjustRefuse = value.code;
  },
  writes: () => mockWrites(),
  items: () => itemState(),
};

// ---------- helpers ----------

function json(data: unknown, status = 200, code = "", message = "success") {
  return HttpResponse.json({ status, code, message, data }, { status });
}

const atScale = (value: string, scale: number) => {
  const scaled = toScaled(value, scale);
  return scaled === null ? value : toFixedScaled(scaled, scale);
};
const optionalScale = (value: string | null, scale: number) => (value === null ? null : atScale(value, scale));
const sameName = (left: string, right: string) => left.trim().toLowerCase() === right.trim().toLowerCase();

function statusOf(item: InventoryItem): StockStatus | null {
  if (item.category === "C") return null;
  const quantity = Number(item.quantityOnHand);
  if (quantity <= 0) return "out";
  if (item.lowStockThreshold !== null && quantity <= Number(item.lowStockThreshold)) return "low";
  return "ok";
}

const withStatus = (item: InventoryItem): InventoryItem => ({ ...item, status: statusOf(item) });
const activeItems = () =>
  itemState()
    .filter((item) => item.isActive)
    .sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0))
    .map(withStatus);

// BRIEF-102 P-2 / P-11: the list as the mock role may read it — no averageCost key without inventory:manage.
function listed(item: InventoryItem): StockListItem {
  const row: StockListItem = { ...item, sinceOpen: sinceOpen[item.id] ?? null };
  if (!mockRoleCan("inventory:manage")) delete row.averageCost;
  return row;
}

function nameTaken(name: string, exceptId?: string) {
  return itemState().some((item) => item.isActive && item.id !== exceptId && sameName(item.name, name));
}

async function readBody(request: Request): Promise<unknown> {
  const text = await request.text();
  return text ? JSON.parse(text) : null;
}

function fields(input: Omit<InventoryItem, "id" | "quantityOnHand" | "averageCost" | "isActive" | "status" | "createdAt" | "updatedAt">) {
  return {
    name: input.name.trim(),
    category: input.category,
    unit: input.unit,
    containerName: input.containerName,
    containerSize: optionalScale(input.containerSize, 3),
    lowStockThreshold: optionalScale(input.lowStockThreshold, 3),
    auto86Enabled: input.auto86Enabled,
    purchaseUnit: input.purchaseUnit,
    unitsPerPurchase: optionalScale(input.unitsPerPurchase, 3),
  };
}

// ---------- handlers ----------

async function createItem(request: Request) {
  const body = await readBody(request);
  logWrite(request, body);
  await delay(controls.writeDelay);
  const key = request.headers.get("idempotency-key");
  const replay = key ? createdByKey.get(key) : undefined;
  if (replay) return json(withStatus(replay), 201);
  const parsed = CreateInventoryItemSchema.safeParse(body);
  if (!parsed.success) return json(null, 400, "VALIDATION_ERROR", "ข้อมูลไม่ถูกต้อง");
  if (nameTaken(parsed.data.name)) return json(null, 409, "INVENTORY_ITEM_NAME_TAKEN", "มีรายการชื่อนี้อยู่แล้ว");
  const now = new Date().toISOString();
  const opening = parsed.data.openingQty !== undefined && Number(parsed.data.openingQty) > 0;
  const created: InventoryItem = {
    id: crypto.randomUUID(),
    ...fields(parsed.data),
    quantityOnHand: opening && parsed.data.openingQty ? atScale(parsed.data.openingQty, 3) : "0.000",
    averageCost: opening ? optionalScale(parsed.data.openingUnitCost ?? null, 4) : null,
    isActive: true,
    status: null,
    createdAt: now,
    updatedAt: now,
  };
  items = [...itemState(), created];
  if (key) createdByKey.set(key, created);
  return json(withStatus(created), 201);
}

async function updateItem(request: Request, id: string) {
  const body = await readBody(request);
  logWrite(request, body);
  await delay(controls.writeDelay);
  const failure = controls.failNextItemWrite;
  controls.failNextItemWrite = null;
  if (failure === "INVENTORY_UNIT_IN_USE") return json(null, 409, failure, "เปลี่ยนหน่วยไม่ได้ — ใช้อยู่ในสูตรเมนู");
  const found = itemState().find((item) => item.id === id);
  if (!found) return json(null, 404, "NOT_FOUND", "ไม่พบรายการสต็อก");
  if (failure === "INVENTORY_ITEM_ARCHIVED" || !found.isActive) {
    return json(null, 409, "INVENTORY_ITEM_ARCHIVED", "รายการนี้ถูกปิดใช้งานแล้ว");
  }
  const parsed = UpdateInventoryItemSchema.safeParse(body);
  if (!parsed.success) return json(null, 400, "VALIDATION_ERROR", "ข้อมูลไม่ถูกต้อง");
  if (nameTaken(parsed.data.name, id)) return json(null, 409, "INVENTORY_ITEM_NAME_TAKEN", "มีรายการชื่อนี้อยู่แล้ว");
  const next: InventoryItem = { ...found, ...fields(parsed.data), updatedAt: new Date().toISOString() };
  items = itemState().map((item) => (item.id === id ? next : item));
  return json(withStatus(next));
}

async function archiveItem(request: Request, id: string) {
  logWrite(request, null);
  await delay(controls.writeDelay);
  const found = itemState().find((item) => item.id === id);
  if (!found) return json(null, 404, "NOT_FOUND", "ไม่พบรายการสต็อก");
  const next = { ...found, isActive: false };
  items = itemState().map((item) => (item.id === id ? next : item));
  return json(withStatus(next));
}

function recipesOf(menu: MenuItem): MenuItemRecipes {
  const variantIds = menu.variants.filter((variant) => variant.isAvailable).map((variant) => variant.id).sort();
  return {
    menuItemId: menu.id,
    variants: variantIds.map((variantId) => ({
      variantId,
      lines: (recipeState()[variantId] ?? [])
        .flatMap((line) => {
          const item = itemState().find((candidate) => candidate.id === line.inventoryItemId);
          if (!item) return [];
          return [
            {
              inventoryItemId: item.id,
              name: item.name,
              category: item.category,
              unit: item.unit,
              containerName: item.containerName,
              containerSize: item.containerSize,
              quantity: line.quantity,
              isActive: item.isActive,
            },
          ];
        })
        .sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0)),
    })),
  };
}

async function replaceRecipe(request: Request, variantId: string) {
  const body = await readBody(request);
  logWrite(request, body);
  controls.recipePuts += 1;
  if (controls.failRecipePutAt === controls.recipePuts) {
    controls.failRecipePutAt = null;
    return HttpResponse.error();
  }
  const parsed = ReplaceRecipeRequestSchema.safeParse(body);
  if (!parsed.success) return json(null, 400, "VALIDATION_ERROR", "ข้อมูลไม่ถูกต้อง");
  const current = (recipeState()[variantId] ?? []).map((line) => line.inventoryItemId);
  const picked = parsed.data.lines.map((line) => itemState().find((item) => item.id === line.inventoryItemId));
  if (picked.some((item) => item === undefined)) return json(null, 404, "NOT_FOUND", "ไม่พบรายการสต็อก");
  // ui.md S2: only adding an archived item is refused; one already in the recipe keeps its line.
  if (picked.some((item) => item && !item.isActive && !current.includes(item.id))) {
    return json(null, 409, "INVENTORY_ITEM_ARCHIVED", "เพิ่มรายการที่ปิดใช้งานแล้วลงในสูตรไม่ได้");
  }
  const lines = parsed.data.lines
    .map((line) => ({ inventoryItemId: line.inventoryItemId, quantity: atScale(line.quantity, 3) }))
    .sort((left, right) => (left.inventoryItemId < right.inventoryItemId ? -1 : 1));
  recipes = { ...recipeState(), [variantId]: lines };
  return json({ variantId, lines });
}

async function openItem(request: Request, id: string) {
  const body = await readBody(request);
  logWrite(request, body);
  await delay(controls.writeDelay);
  const failure = controls.failOpenOnce;
  controls.failOpenOnce = null;
  if (failure === "network") return HttpResponse.error();
  if (failure) return json(null, OPEN_REFUSALS[failure].status, failure, OPEN_REFUSALS[failure].message);
  const parsed = OpenContainerRequestSchema.safeParse(body);
  const item = itemState().find((candidate) => candidate.id === id);
  if (!parsed.success) return json(null, 400, "VALIDATION_ERROR", "ข้อมูลไม่ถูกต้อง");
  if (!item?.containerSize) return json(null, 404, "NOT_FOUND", "ไม่พบรายการสต็อก");
  const openId = crypto.randomUUID();
  opens = new Map(opens).set(openId, { itemId: id, before: sinceOpen[id] ?? null });
  sinceOpen = { ...sinceOpen, [id]: { used: "0.000", size: item.containerSize } };
  return json({ id: openId, openedAt: new Date().toISOString(), previous: OPEN_RESULTS[controls.openResult] });
}

async function undoOpen(request: Request, openId: string) {
  logWrite(request, null);
  await delay(controls.writeDelay);
  const refusal = controls.undoFailOnce;
  controls.undoFailOnce = null;
  if (refusal) return json(null, refusal, UNDO_REFUSALS[refusal].code, UNDO_REFUSALS[refusal].message);
  const open = opens.get(openId);
  if (!open) return json(null, 404, "NOT_FOUND", "ไม่พบการเปิดนี้");
  sinceOpen = { ...sinceOpen, [open.itemId]: open.before };
  return json({ id: openId, undoneAt: new Date().toISOString() });
}

// ---------- loss handlers (BRIEF-106 P-9) ----------

const at3 = (value: string) => atScale(value, 3);
const explainedOf = (open: StockLossOpen) => sumQty(open.explanations.map((entry) => entry.qty));

// As LOSS_LIST_SQL: totals over the item's measured opens, value = (missing − explained + unmet) × cost.
function lossRow(item: InventoryItem, data: ItemLoss): StockLossRow {
  const missing = sumQty(data.opens.map((open) => open.missing));
  const explained = sumQty(data.opens.map(explainedOf));
  const unmet = sumQty(data.overrides.map((entry) => entry.unmetQty ?? "0"));
  const overThreshold = data.opens.some((open) => open.overThreshold);
  const soldBeyond = data.opens.some((open) => open.soldBeyond);
  return {
    inventoryItemId: item.id,
    name: item.name,
    unit: item.unit,
    opens: data.opens.length,
    used: at3(sumQty(data.opens.map((open) => open.used))),
    missing: at3(missing),
    explained: at3(explained),
    unmetQty: at3(unmet),
    unaccounted: at3(sumQty([subtractQty(missing, explained), unmet])),
    unaccountedValue: sumMoney([valueOf(subtractQty(missing, explained), item.averageCost), valueOf(unmet, item.averageCost)]),
    flagged: overThreshold || soldBeyond || compareQty(unmet, "0") > 0,
    overThreshold,
    soldBeyond,
  };
}

function lossRows(flaggedOnly: boolean): StockLossRow[] {
  return Object.entries(lossState())
    .flatMap(([id, data]) => {
      const item = itemState().find((candidate) => candidate.id === id);
      return item ? [lossRow(item, data)] : [];
    })
    .filter((row) => !flaggedOnly || row.flagged)
    .sort((left, right) => Number(right.unaccountedValue) - Number(left.unaccountedValue) || (left.name < right.name ? -1 : 1));
}

async function lossGate(): Promise<Response | null> {
  if (controls.lossMode === "delay") await delay(LOSS_DELAY_MS);
  if (controls.lossMode === "error") return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
  return null;
}

async function listLoss(request: Request) {
  const failed = await lossGate();
  if (failed) return failed;
  if (controls.lossMode === "empty") return json({ items: [] });
  return json({ items: lossRows(new URL(request.url).searchParams.get("flagged") === "true") });
}

async function itemLoss(id: string) {
  const failed = await lossGate();
  if (failed) return failed;
  const item = itemState().find((candidate) => candidate.id === id);
  if (!item) return json(null, 404, "NOT_FOUND", "ไม่พบรายการสต็อก");
  const data = controls.lossMode === "empty" ? undefined : lossState()[id];
  const detail: StockLossDetail = {
    item: { id: item.id, name: item.name, unit: item.unit, containerName: item.containerName, containerSize: item.containerSize },
    opens: data?.opens ?? [],
    overrides: data?.overrides ?? [],
  };
  return json(detail);
}

async function explain(request: Request, openId: string) {
  const body = await readBody(request);
  logWrite(request, body);
  await delay(controls.writeDelay);
  const failure = controls.failExplainOnce;
  controls.failExplainOnce = null;
  if (failure === "network") return HttpResponse.error();
  const key = request.headers.get("idempotency-key");
  const replay = key ? explainedByKey.get(key) : undefined;
  if (replay) return json(replay, 201);
  const parsed = CreateLossExplanationSchema.safeParse(body);
  if (!parsed.success) return json(null, 400, "VALIDATION_ERROR", "ข้อมูลไม่ถูกต้อง");
  const entry = Object.entries(lossState()).find(([, data]) => data.opens.some((open) => open.id === openId));
  const open = entry?.[1].opens.find((candidate) => candidate.id === openId);
  if (!entry || !open) return json(null, 404, "NOT_FOUND", "ไม่พบการเปิดนี้");
  if (compareQty(parsed.data.qty, subtractQty(open.missing, explainedOf(open))) > 0) {
    return json(null, 400, "VALIDATION_ERROR", "จำนวนเกินของที่หายในภาชนะนี้");
  }
  const created: LossExplanation = {
    id: crypto.randomUUID(),
    qty: at3(parsed.data.qty),
    reason: parsed.data.reason,
    note: parsed.data.note ?? null,
    createdBy: BEAM,
    createdAt: new Date().toISOString(),
  };
  const next = { ...open, explanations: [...open.explanations, created] };
  loss = { ...lossState(), [entry[0]]: { ...entry[1], opens: entry[1].opens.map((candidate) => (candidate.id === openId ? next : candidate)) } };
  if (key) explainedByKey.set(key, created);
  return json(created, 201);
}

async function adjust(request: Request, id: string) {
  const body = await readBody(request);
  logWrite(request, body);
  await delay(controls.writeDelay);
  const failure = controls.failAdjustOnce;
  controls.failAdjustOnce = null;
  if (failure === "network") return HttpResponse.error();
  const refusal = controls.adjustRefuse;
  controls.adjustRefuse = null;
  if (refusal) return json(null, ADJUST_REFUSALS[refusal].status, refusal, ADJUST_REFUSALS[refusal].message);
  const parsed = CreateStockAdjustmentSchema.safeParse(body);
  if (!parsed.success) return json(null, 400, "VALIDATION_ERROR", "ข้อมูลไม่ถูกต้อง");
  const replay = adjustedByKey.get(parsed.data.clientKey);
  if (replay) return json(replay, 201);
  const item = itemState().find((candidate) => candidate.id === id);
  if (!item) return json(null, 404, "NOT_FOUND", "ไม่พบรายการสต็อก");
  const delta = parsed.data.direction === "in" ? parsed.data.qty : `-${parsed.data.qty}`;
  const quantityOnHand = at3(sumQty([item.quantityOnHand, delta]));
  items = itemState().map((candidate) => (candidate.id === id ? { ...candidate, quantityOnHand } : candidate));
  const result = { transactionId: crypto.randomUUID(), quantityOnHand };
  adjustedByKey.set(parsed.data.clientKey, result);
  return json(result, 201);
}

/** `menuItems` reads the menu mock's state, so this file never imports menu.ts (menu.ts imports logWrite from here). */
export function createInventoryHandlers(menuItems: () => MenuItem[]) {
  return [
    http.get("*/api/inventory/items", async () => {
      await delay(controls.listDelay);
      if (controls.listMode === "error") return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
      return json(controls.listMode === "empty" ? [] : activeItems().map(listed));
    }),
    http.post("*/api/inventory/items", ({ request }) => createItem(request)),
    http.patch("*/api/inventory/items/:id", ({ request, params }) => updateItem(request, String(params.id))),
    http.post("*/api/inventory/items/:id/archive", ({ request, params }) => archiveItem(request, String(params.id))),
    http.post("*/api/inventory/items/:id/open", ({ request, params }) => openItem(request, String(params.id))),
    http.delete("*/api/inventory/opens/:id", ({ request, params }) => undoOpen(request, String(params.id))),
    http.get("*/api/inventory/loss", ({ request }) => listLoss(request)),
    http.get("*/api/inventory/items/:id/loss", ({ params }) => itemLoss(String(params.id))),
    http.post("*/api/inventory/opens/:id/explanations", ({ request, params }) => explain(request, String(params.id))),
    http.post("*/api/inventory/items/:id/adjustments", ({ request, params }) => adjust(request, String(params.id))),
    http.get("*/api/menu/items/:id/ingredients", ({ params }) => {
      const menu = menuItems().find((item) => item.id === params.id);
      return menu ? json(recipesOf(menu)) : json(null, 404, "NOT_FOUND", "ไม่พบเมนู");
    }),
    http.put("*/api/menu/variants/:id/ingredients", ({ request, params }) => replaceRecipe(request, String(params.id))),
  ];
}
