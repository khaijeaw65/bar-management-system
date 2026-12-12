import {
  CheckStockOverrideSchema,
  CreateInventoryItemSchema,
  CreateStockOverrideRequestSchema,
  PutStockCountSchema,
  StockCountCurrentSchema,
  CreateLossExplanationSchema,
  CreateStockAdjustmentSchema,
  OpenContainerRequestSchema,
  ReplaceRecipeRequestSchema,
  UpdateInventoryItemSchema,
  type BlockedIngredient,
  type ContainerOpenPrevious,
  type InventoryItem,
  type InventoryTransaction,
  type StockCountCurrent,
  type StockCountDraft,
  type StockCountVariance,
  type StockOverrideRow,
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
  // BRIEF-126 P-6: set on-hand stock; the status follows on read, as the list derives it.
  | { kind: "quantity"; item: string; value: string }
  // BRIEF-106 P-9
  | { kind: "lossMode"; mode: "delay" | "empty" | "error" | null }
  | { kind: "failExplainOnce"; value: "network" }
  | { kind: "failAdjustOnce"; value: "network" }
  | { kind: "adjustRefuse"; code: AdjustRefusal }
  // BRIEF-108 P-10
  | { kind: "overridesMode"; mode: ListMode }
  | { kind: "historyMode"; mode: ListMode }
  | { kind: "failCheckOnce"; value: "network" }
  | { kind: "checkMissing" }
  | { kind: "countMode"; mode: CountMode }
  | { kind: "failSubmitOnce"; value: "network" }
  | { kind: "submitRefuse" }
  | { kind: "failConfirmOnce"; value: "network" }
  // BRIEF-114 P-10
  | { kind: "stockMode"; mode: StockMode }
  | { kind: "overrideFail"; fail: OverrideFail }
  | { kind: "overrideResult"; result: OverrideResult }
  | { kind: "overrideDelay"; ms: number };

export type StockMode = "single" | "noContainer" | "multi" | "partial" | null;
export type OverrideFail = "network" | "badQty" | "secondBlocker" | "forbidden" | "missing" | null;
export type OverrideResult = "alreadyOpen" | "closed" | null;

type ListMode = "delay" | "empty" | "error" | null;
export type CountMode = "none" | "draft" | "submitted" | "delay" | "error";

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
  overridesMode: null as ListMode,
  historyMode: null as ListMode,
  failCheckOnce: null as "network" | null,
  checkMissing: false,
  countLoad: null as "delay" | "error" | null,
  failSubmitOnce: null as "network" | null,
  submitRefuse: false,
  failConfirmOnce: null as "network" | null,
  overrideFail: null as OverrideFail,
  overrideResult: null as OverrideResult,
  overrideDelay: 0,
});
let controls = defaults();
const freedMenuIds = new Set<string>();
let readMenu: () => MenuItem[] = () => [];
let updateMenu: (updater: (current: MenuItem[]) => MenuItem[]) => void = () => {};

const SINGHA_ID = "11111111-1111-4111-8111-111111111111";
const MOJITO_ID = "22222222-2222-4222-8222-222222222222";
const MOJITO_LARGE_ID = "55555555-5555-4555-8555-555555555555";

export const JAMESON_BLOCKER: BlockedIngredient = {
  inventoryItemId: stockIds.jameson,
  name: "Jameson",
  containerName: "ขวด",
  containerSize: "700.000",
  unit: "ml",
};

const GIN_BLOCKER: BlockedIngredient = {
  inventoryItemId: stockIds.gin,
  name: "Gin",
  containerName: "ขวด",
  containerSize: "700.000",
  unit: "ml",
};

const SYRUP_BLOCKER: BlockedIngredient = {
  inventoryItemId: stockIds.syrup,
  name: "Syrup",
  containerName: null,
  containerSize: null,
  unit: "ml",
};

function clearBlockers(menu: MenuItem): MenuItem {
  return {
    ...menu,
    availableNow: true,
    unavailableReason: null,
    variants: menu.variants.map((variant) => {
      const rest = { ...variant };
      delete rest.blockedBy;
      return rest;
    }),
  };
}

function blockWholeItem(menu: MenuItem, blockers: BlockedIngredient[]): MenuItem {
  return {
    ...menu,
    availableNow: false,
    unavailableReason: "out_of_stock",
    variants: menu.variants.map((variant) => ({ ...variant, blockedBy: blockers })),
  };
}

function applyStockMode(mode: StockMode): void {
  freedMenuIds.clear();
  updateMenu((current) =>
    current.map((menu) => {
      if (menu.id === SINGHA_ID) {
        if (mode === "single") return blockWholeItem(menu, [JAMESON_BLOCKER]);
        if (mode === "noContainer") return blockWholeItem(menu, [SYRUP_BLOCKER]);
        if (mode === "multi") return blockWholeItem(menu, [JAMESON_BLOCKER, GIN_BLOCKER]);
        return clearBlockers(menu);
      }
      if (menu.id === MOJITO_ID) {
        if (mode === "partial") {
          return {
            ...clearBlockers(menu),
            variants: menu.variants.map((variant) =>
              variant.id === MOJITO_LARGE_ID ? { ...variant, blockedBy: [GIN_BLOCKER] } : variant,
            ),
          };
        }
        return clearBlockers(menu);
      }
      return menu;
    }),
  );
}

/** BRIEF-114 P-10: called by POS send mock to check if a 409 item has already been rescued. */
export function isMenuStockFreed(menuItemId: string): boolean {
  return freedMenuIds.has(menuItemId);
}

/** BRIEF-114 P-10: marks an item blocked by Jameson on every variant after a 409 out_of_stock send. */
export function blockMenuByJameson(menuItemId: string): void {
  updateMenu((current) => current.map((menu) => (menu.id === menuItemId ? blockWholeItem(menu, [JAMESON_BLOCKER]) : menu)));
}

export function resetInventory(): void {
  items = null;
  recipes = null;
  createdByKey.clear();
  sinceOpen = sinceOpenSeed();
  opens = new Map();
  loss = null;
  explainedByKey.clear();
  adjustedByKey.clear();
  overrides = null;
  saveCount(null);
  freedMenuIds.clear();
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
    if (value.kind === "quantity") {
      items = itemState().map((item) => (item.id === value.item ? { ...item, quantityOnHand: value.value } : item));
    }
    if (value.kind === "lossMode") controls.lossMode = value.mode;
    if (value.kind === "failExplainOnce") controls.failExplainOnce = value.value;
    if (value.kind === "failAdjustOnce") controls.failAdjustOnce = value.value;
    if (value.kind === "adjustRefuse") controls.adjustRefuse = value.code;
    reviewControl(value);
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

/** `menuItems` / `setMenu` wire the menu mock's state so this file never imports menu.ts (menu.ts imports logWrite from here). */
export function createInventoryHandlers(
  menuItems: () => MenuItem[],
  setMenu?: (updater: (current: MenuItem[]) => MenuItem[]) => void,
) {
  readMenu = menuItems;
  updateMenu = setMenu ?? (() => {});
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
    ...reviewHandlers(),
    http.get("*/api/menu/items/:id/ingredients", ({ params }) => {
      const menu = menuItems().find((item) => item.id === params.id);
      return menu ? json(recipesOf(menu)) : json(null, 404, "NOT_FOUND", "ไม่พบเมนู");
    }),
    http.put("*/api/menu/variants/:id/ingredients", ({ request, params }) => replaceRecipe(request, String(params.id))),
  ];
}

// ---------- override review, count, history (BRIEF-108 P-10) ----------

const LIST_DELAY_MS = 2000;
const GIN_MENU = "44444444-4444-4444-8444-444444444444";

function claim(seed: Pick<StockOverrideRow, "id" | "inventoryItemId" | "staff" | "createdAt" | "claimedQty" | "status"> & Partial<StockOverrideRow>): StockOverrideRow {
  const item = stockSeed.find((candidate) => candidate.id === seed.inventoryItemId);
  if (!item) throw new Error(`no stock seed ${seed.inventoryItemId}`);
  return {
    itemName: item.name,
    unit: item.unit,
    containerName: item.containerName,
    containerSize: item.containerSize,
    menuItemId: GIN_MENU,
    systemQty: "0.000",
    unmetQty: null,
    unmetValue: null,
    resolvedByType: null,
    resolvedAt: null,
    clearedAt: null,
    checkedBy: null,
    checkedAt: null,
    checkNote: null,
    ...seed,
  };
}

// Newest first, as the API. Jameson's row is the loss-detail override f0…01 with the same values.
const overrideSeed = (): StockOverrideRow[] => [
  claim({ id: "f0000000-0000-4000-8000-000000000002", inventoryItemId: stockIds.gin, staff: BEAM, createdAt: hoursAgo(5), claimedQty: "300.000", status: "open" }),
  claim({
    id: "f0000000-0000-4000-8000-000000000001",
    inventoryItemId: stockIds.jameson,
    menuItemId: "22222222-2222-4222-8222-222222222222",
    staff: TON,
    createdAt: hoursAgo(30),
    claimedQty: "100.000",
    status: "unmet",
    unmetQty: "30.000",
    unmetValue: "45.00",
    resolvedByType: "container_open",
    resolvedAt: hoursAgo(20),
  }),
  claim({
    id: "f0000000-0000-4000-8000-000000000003",
    inventoryItemId: stockIds.wings,
    menuItemId: "33333333-3333-4333-8333-333333333333",
    staff: TON,
    createdAt: hoursAgo(72),
    claimedQty: "6.000",
    status: "met",
    resolvedByType: "count",
    resolvedAt: hoursAgo(48),
    checkedBy: BEAM,
    checkedAt: hoursAgo(47),
  }),
];

let overrides: StockOverrideRow[] | null = null;
const overrideState = () => (overrides ??= overrideSeed());

async function listGate(mode: ListMode): Promise<Response | null> {
  if (mode === "delay") await delay(LIST_DELAY_MS);
  if (mode === "error") return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
  return null;
}

async function listOverrides(request: Request) {
  const failed = await listGate(controls.overridesMode);
  if (failed) return failed;
  if (controls.overridesMode === "empty") return json({ items: [] });
  const status = new URL(request.url).searchParams.get("status");
  return json({ items: overrideState().filter((row) => status === null || row.status === status) });
}

async function checkOverride(request: Request, id: string) {
  const body = await readBody(request);
  logWrite(request, body);
  await delay(controls.writeDelay);
  const failure = controls.failCheckOnce;
  const missing = controls.checkMissing;
  controls.failCheckOnce = null;
  controls.checkMissing = false;
  if (failure === "network") return HttpResponse.error();
  const parsed = CheckStockOverrideSchema.safeParse(body);
  if (!parsed.success) return json(null, 400, "VALIDATION_ERROR", "หมายเหตุยาวเกิน 500 ตัวอักษร");
  const found = overrideState().find((row) => row.id === id);
  if (missing || !found) return json(null, 404, "NOT_FOUND", "ไม่พบรายการนี้");
  if (found.checkedAt !== null) return json(found);
  const note = parsed.data.note ? parsed.data.note : null;
  const checked: StockOverrideRow = { ...found, checkedBy: BEAM, checkedAt: new Date().toISOString(), checkNote: note };
  overrides = overrideState().map((row) => (row.id === id ? checked : row));
  return json(checked);
}

// The count lives in sessionStorage too, so a reload reads it back as the server would (AC 8).
const COUNT_KEY = "pos-mock-count";
const COUNT_ID = "c0000000-0000-4000-8000-000000000001";
let count: StockCountCurrent = null;
let countLoaded = false;

function loadCount(): StockCountCurrent {
  if (!countLoaded && typeof sessionStorage !== "undefined") {
    const stored = sessionStorage.getItem(COUNT_KEY);
    count = stored ? StockCountCurrentSchema.parse(JSON.parse(stored)) : null;
  }
  countLoaded = true;
  return count;
}

function saveCount(next: StockCountCurrent): void {
  count = next;
  countLoaded = true;
  if (typeof sessionStorage === "undefined") return;
  if (next === null) sessionStorage.removeItem(COUNT_KEY);
  else sessionStorage.setItem(COUNT_KEY, JSON.stringify(next));
}

const countable = (item: InventoryItem) => item.isActive && item.category !== "C";
const byName = <T extends { name: string }>(left: T, right: T) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0);

function draftOf(lines: Array<{ inventoryItemId: string; countedQty: string | null }>, countedBy: StockCountDraft["countedBy"]): StockCountDraft {
  const named = lines.flatMap((line) => {
    const item = itemState().find((candidate) => candidate.id === line.inventoryItemId);
    return item ? [{ inventoryItemId: item.id, name: item.name, unit: item.unit, countedQty: line.countedQty === null ? null : at3(line.countedQty) }] : [];
  });
  return { id: COUNT_ID, status: "draft", countedBy, lines: named.sort(byName) };
}

// P-10: difference = counted − seed on-hand; value = difference × cost, half away from zero (null cost → 0.00).
function varianceOf(lines: Array<{ inventoryItemId: string; countedQty: string }>): StockCountVariance {
  const rows = lines.flatMap((line) => {
    const item = itemState().find((candidate) => candidate.id === line.inventoryItemId);
    if (!item) return [];
    const difference = at3(subtractQty(line.countedQty, item.quantityOnHand));
    const value = valueOf(difference, item.averageCost);
    return [{ inventoryItemId: item.id, name: item.name, unit: item.unit, countedQty: at3(line.countedQty), systemQty: item.quantityOnHand, difference, differenceValue: value }];
  });
  return {
    id: COUNT_ID,
    status: "submitted",
    submittedAt: new Date().toISOString(),
    lines: rows.sort(byName),
    totalDifferenceValue: sumMoney(rows.map((row) => row.differenceValue)),
  };
}

const SUBMITTED_LINES = [
  { inventoryItemId: stockIds.gin, countedQty: "100" },
  { inventoryItemId: stockIds.jameson, countedQty: "1100" },
  { inventoryItemId: stockIds.syrup, countedQty: "450" },
];

function setCountMode(mode: CountMode): void {
  controls.countLoad = mode === "delay" || mode === "error" ? mode : null;
  if (mode === "none") saveCount(null);
  if (mode === "draft") saveCount(draftOf([{ inventoryItemId: stockIds.jameson, countedQty: "900" }], BEAM));
  if (mode === "submitted") saveCount(varianceOf(SUBMITTED_LINES));
}

async function currentCount() {
  if (controls.countLoad === "delay") await delay(LIST_DELAY_MS);
  if (controls.countLoad === "error") return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
  return json(loadCount());
}

async function putCount(request: Request) {
  const body = await readBody(request);
  logWrite(request, body);
  await delay(controls.writeDelay);
  const current = loadCount();
  if (current?.status === "submitted") return json(null, 409, "CONFLICT", "มีการนับที่รอยืนยันอยู่");
  const parsed = PutStockCountSchema.safeParse(body);
  if (!parsed.success) return json(null, 400, "VALIDATION_ERROR", "ข้อมูลไม่ถูกต้อง");
  const items = parsed.data.lines.map((line) => itemState().find((item) => item.id === line.inventoryItemId));
  if (items.some((item) => !item || !countable(item))) return json(null, 400, "VALIDATION_ERROR", "รายการนี้นับไม่ได้");
  // A new draft belongs to the caller (the mock manager is Beam).
  const draft = draftOf(parsed.data.lines, current === null ? BEAM : current.countedBy);
  saveCount(draft);
  return json(draft);
}

async function submitCount(request: Request) {
  logWrite(request, null);
  await delay(controls.writeDelay);
  const failure = controls.failSubmitOnce;
  const refuse = controls.submitRefuse;
  controls.failSubmitOnce = null;
  controls.submitRefuse = false;
  if (failure === "network") return HttpResponse.error();
  if (refuse) return json(null, 400, "VALIDATION_ERROR", "รายการนี้นับไม่ได้");
  const current = loadCount();
  if (!current) return json(null, 404, "NOT_FOUND", "ไม่มีการนับที่เปิดอยู่");
  if (current.status === "submitted") return json(current);
  const counted = current.lines.flatMap((line) => (line.countedQty === null ? [] : [{ inventoryItemId: line.inventoryItemId, countedQty: line.countedQty }]));
  if (counted.length === 0) return json(null, 400, "VALIDATION_ERROR", "ยังไม่ได้นับรายการใด");
  const variance = varianceOf(counted);
  saveCount(variance);
  return json(variance);
}

async function confirmCount(request: Request, id: string) {
  logWrite(request, null);
  await delay(controls.writeDelay);
  const failure = controls.failConfirmOnce;
  controls.failConfirmOnce = null;
  if (failure === "network") return HttpResponse.error();
  const current = loadCount();
  if (!current || current.id !== id) return json(null, 404, "NOT_FOUND", "ไม่พบการนับสต็อก");
  if (current.status === "draft") return json(null, 409, "INVALID_STATE_TRANSITION", "การนับนี้ยังไม่ได้ส่งยอด");
  const counted = new Map(current.lines.map((line) => [line.inventoryItemId, line.countedQty]));
  items = itemState().map((item) => {
    const quantityOnHand = counted.get(item.id);
    return quantityOnHand === undefined ? item : { ...item, quantityOnHand };
  });
  saveCount(null);
  return json({
    id,
    status: "confirmed",
    confirmedAt: new Date().toISOString(),
    applied: current.lines.filter((line) => compareQty(line.difference, "0") !== 0).length,
    totalDifferenceValue: current.totalDifferenceValue,
  });
}

function tx(seed: Pick<InventoryTransaction, "id" | "inventoryItemId" | "txType" | "deltaQuantity" | "createdBy" | "createdAt"> & Partial<InventoryTransaction>): InventoryTransaction {
  const item = stockSeed.find((candidate) => candidate.id === seed.inventoryItemId);
  if (!item) throw new Error(`no stock seed ${seed.inventoryItemId}`);
  return { itemName: item.name, reason: null, note: null, unitCostSnapshot: item.averageCost, referenceType: null, referenceId: null, ...seed };
}

// P-10: two pages, the first ends with nextCursor "page-2".
const historyPages = (): InventoryTransaction[][] => [
  [
    tx({ id: "e1000000-0000-4000-8000-000000000001", inventoryItemId: stockIds.jameson, txType: "count", deltaQuantity: "-120.000", createdBy: BEAM, createdAt: hoursAgo(2), referenceType: "stock_count", referenceId: COUNT_ID }),
    tx({ id: "e1000000-0000-4000-8000-000000000002", inventoryItemId: stockIds.jameson, txType: "adjustment", deltaQuantity: "-700.000", reason: "spill", createdBy: BEAM, createdAt: hoursAgo(3), referenceType: "manual" }),
    tx({ id: "e1000000-0000-4000-8000-000000000003", inventoryItemId: stockIds.gin, txType: "usage", deltaQuantity: "-30.000", createdBy: TON, createdAt: hoursAgo(4), referenceType: "order_item", referenceId: "e2000000-0000-4000-8000-000000000001" }),
  ],
  [
    tx({ id: "e1000000-0000-4000-8000-000000000004", inventoryItemId: stockIds.syrup, txType: "purchase", deltaQuantity: "750.000", createdBy: BEAM, createdAt: hoursAgo(50), referenceType: "stock_receipt", referenceId: "e2000000-0000-4000-8000-000000000002" }),
    tx({ id: "e1000000-0000-4000-8000-000000000005", inventoryItemId: stockIds.wings, txType: "opening", deltaQuantity: "40.000", createdBy: null, createdAt: hoursAgo(200) }),
  ],
];

async function listTransactions(request: Request) {
  const failed = await listGate(controls.historyMode);
  if (failed) return failed;
  if (controls.historyMode === "empty") return json({ items: [], nextCursor: null });
  const params = new URL(request.url).searchParams;
  const keep = (row: InventoryTransaction) =>
    (params.get("type") === null || row.txType === params.get("type")) && (params.get("itemId") === null || row.inventoryItemId === params.get("itemId"));
  const [first = [], second = []] = historyPages().map((page) => page.filter(keep));
  if (params.get("cursor") === "page-2") return json({ items: second, nextCursor: null });
  return json({ items: first, nextCursor: second.length > 0 ? "page-2" : null });
}

function reviewControl(value: StockControl): void {
  if (value.kind === "overridesMode") controls.overridesMode = value.mode;
  if (value.kind === "historyMode") controls.historyMode = value.mode;
  if (value.kind === "failCheckOnce") controls.failCheckOnce = value.value;
  if (value.kind === "checkMissing") controls.checkMissing = true;
  if (value.kind === "countMode") setCountMode(value.mode);
  if (value.kind === "failSubmitOnce") controls.failSubmitOnce = value.value;
  if (value.kind === "submitRefuse") controls.submitRefuse = true;
  if (value.kind === "failConfirmOnce") controls.failConfirmOnce = value.value;
  if (value.kind === "stockMode") applyStockMode(value.mode);
  if (value.kind === "overrideFail") controls.overrideFail = value.fail;
  if (value.kind === "overrideResult") controls.overrideResult = value.result;
  if (value.kind === "overrideDelay") controls.overrideDelay = value.ms;
}

async function createOverride(request: Request) {
  const body = await readBody(request);
  logWrite(request, body);
  await delay(controls.overrideDelay);
  const fail = controls.overrideFail;
  const result = controls.overrideResult;
  controls.overrideFail = null;
  controls.overrideResult = null;
  if (fail === "network") return HttpResponse.error();
  if (fail === "forbidden") return json(null, 403, "FORBIDDEN", "ต้องใช้สิทธิ์ เปิด/ปิดขายเมนู");
  if (fail === "missing") return json(null, 404, "NOT_FOUND", "ไม่พบเมนู");
  if (fail === "badQty") return json(null, 400, "VALIDATION_ERROR", "จำนวนไม่ถูกต้อง");
  const parsed = CreateStockOverrideRequestSchema.safeParse(body);
  if (!parsed.success) return json(null, 400, "VALIDATION_ERROR", "จำนวนไม่ถูกต้อง");
  const menuItemId = parsed.data.menuItemId;
  if (fail === "secondBlocker") {
    updateMenu((current) =>
      current.map((menu) => (menu.id === menuItemId ? blockWholeItem(menu, [JAMESON_BLOCKER, GIN_BLOCKER]) : menu)),
    );
    return json(null, 400, "VALIDATION_ERROR", "ระบุจำนวนคงเหลือได้เมื่อมีวัตถุดิบหมดเพียง 1 รายการ");
  }
  const found = readMenu().find((menu) => menu.id === menuItemId);
  if (!found) return json(null, 404, "NOT_FOUND", "ไม่พบเมนู");
  if (result === "alreadyOpen") {
    freedMenuIds.add(menuItemId);
    updateMenu((current) => current.map((menu) => (menu.id === menuItemId ? clearBlockers(menu) : menu)));
    return json({ menuItemId, overrides: [] });
  }
  if (result === "closed") {
    updateMenu((current) =>
      current.map((menu) =>
        menu.id === menuItemId
          ? { ...clearBlockers(menu), availableNow: false, unavailableReason: "sold_out" }
          : menu,
      ),
    );
    return json({ menuItemId, overrides: [] });
  }
  const blockerIds = [
    ...new Set(found.variants.flatMap((variant) => (variant.blockedBy ?? []).map((blocker) => blocker.inventoryItemId))),
  ];
  if (blockerIds.length > 1 && parsed.data.claimedQty !== undefined) {
    return json(null, 400, "VALIDATION_ERROR", "ระบุจำนวนคงเหลือได้เมื่อมีวัตถุดิบหมดเพียง 1 รายการ");
  }
  const claimedQty = parsed.data.claimedQty === undefined ? null : at3(parsed.data.claimedQty);
  const now = new Date().toISOString();
  const created = blockerIds.map((inventoryItemId) => ({
    id: crypto.randomUUID(),
    inventoryItemId,
    systemQty: "0.000",
    claimedQty,
    createdAt: now,
  }));
  freedMenuIds.add(menuItemId);
  updateMenu((current) => current.map((menu) => (menu.id === menuItemId ? clearBlockers(menu) : menu)));
  return json({ menuItemId, overrides: created });
}

function reviewHandlers() {
  return [
    http.get("*/api/inventory/overrides", ({ request }) => listOverrides(request)),
    http.post("*/api/inventory/overrides", ({ request }) => createOverride(request)),
    http.post("*/api/inventory/overrides/:id/check", ({ request, params }) => checkOverride(request, String(params.id))),
    http.get("*/api/inventory/counts/current", () => currentCount()),
    http.put("*/api/inventory/counts/current", ({ request }) => putCount(request)),
    http.post("*/api/inventory/counts/current/submit", ({ request }) => submitCount(request)),
    http.post("*/api/inventory/counts/:id/confirm", ({ request, params }) => confirmCount(request, String(params.id))),
    http.get("*/api/inventory/transactions", ({ request }) => listTransactions(request)),
  ];
}
