import {
  CreateImageUploadUrlSchema,
  CreatePurchaseOrderSchema,
  CreateReceiptSchema,
  CreateReorderPosSchema,
  CreateSupplierSchema,
  MarkReceiptPaidSchema,
  SetDefaultSupplierSchema,
  UpdateSupplierSchema,
  type CreatePurchaseOrder,
  type CreateReceipt,
  type InventoryItem,
  type PurchaseOrder,
  type PurchaseOrderLine,
  type PurchaseOrderStatus,
  type Receipt,
  type ReceiptLine,
  type ReorderItem,
  type ReorderPosResult,
  type Supplier,
} from "@bar/contracts";
import { delay, http, HttpResponse } from "msw";
import { divRoundHalfUp, fromScaled, toFixedScaled, toScaled } from "@/lib/stock/decimal";
import { UNIT_WORDS } from "@/lib/stock/quantity";
import { addDays, businessToday } from "@/lib/utils/business-date";
import { logWrite, stockIds, stockMockControls } from "./inventory";
import { mockBucket } from "./menu";

// BRIEF-107 P-14: suppliers, purchase orders and receipts on the existing stock seed (no change to stockSeed).
const id = (n: number) => `b0000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

export const purchasingIds = {
  charoenphol: id(1),
  changthong: id(2),
  market: id(3),
  makro: id(4),
  po9: id(11),
  po10: id(12),
  po11: id(13),
  po12: id(14),
  po13: id(15),
  rUnpaid: id(21),
  rCash: id(22),
  rOverdue: id(23),
  rPaid: id(24),
};

// receipt-canceller.service.ts:88 and the other API messages, word for word.
const MESSAGES = {
  SUPPLIER_NAME_TAKEN: "ชื่อผู้ขายนี้มีอยู่แล้ว",
  PO_NOT_OPEN: "ใบสั่งซื้อนี้ปิดแล้ว",
  RECEIPT_CANCEL_BLOCKED: "มีใบรับที่ใหม่กว่าใช้รายการนี้แล้ว — ใช้การปรับสต็อกแทน",
} as const;

type Refusal = keyof typeof MESSAGES;
type ListScreen = "suppliers" | "orders" | "receipts" | "reorder";
type FailOp = "receipt" | "send" | "markPaid" | "reorder" | "setSupplier";
type ListMode = "delay" | "empty" | "error" | null;

export type PurchasingControl =
  | { kind: "listMode"; screen: ListScreen; mode: ListMode }
  | { kind: "pageSize"; screen: "orders" | "receipts"; value: number }
  | { kind: "writeDelay"; ms: number }
  | { kind: "failOnce"; op: FailOp; value: "network" }
  | { kind: "refuse"; op: "supplier" | "send" | "receipt" | "cancelReceipt"; code: Refusal }
  | { kind: "photoFail" };

const LIST_DELAY_MS = 2000;

// ---------- maths (BigInt, as the app — P-7) ----------

const qty3 = (value: string) => toFixedScaled(toScaled(value, 3) ?? BigInt(0), 3);
const money = (value: string) => toFixedScaled(toScaled(value, 2) ?? BigInt(0), 2);
const lineTotalOf = (qty: string, price: string) =>
  toFixedScaled(divRoundHalfUp((toScaled(qty, 3) ?? BigInt(0)) * (toScaled(price, 2) ?? BigInt(0)), BigInt(1000)), 2);
const sum = (values: readonly string[]) => toFixedScaled(values.reduce((total, value) => total + (toScaled(value, 2) ?? BigInt(0)), BigInt(0)), 2);

// ---------- dates: computed at load, so due / overdue rules always hold ----------

const today = () => businessToday(new Date(), "00:00");
const at = (daysAgo: number) => `${addDays(today(), -daysAgo)}T03:00:00.000Z`;

// ---------- seed ----------

function supplier(n: number, name: string, contactName: string | null, lineId: string | null, creditDays: number): Supplier {
  return { id: id(n), name, contactName, phone: null, lineId, creditDays, note: null, isActive: true, createdAt: at(30), updatedAt: at(30) };
}

const supplierSeed = (): Supplier[] => [
  supplier(1, "เจริญผล ลิคเคอร์", "คุณเอ็ม", "@charoenphol-sales", 30),
  supplier(2, "ช้างทอง ดิสทริบิวชั่น", "คุณนก", "@changthong-keg", 7),
  supplier(3, "ตลาดสดหน้าซอย", null, null, 0),
  supplier(4, "แม็คโคร สาขาลาดพร้าว", null, null, 0),
];

const CASE = { purchaseUnit: "ลัง", unitsPerPurchase: "8400.000", containerName: "ขวด", containerSize: "700.000", unit: "ml" } as const;

function poLine(itemId: string, qty: string, price: string | null, unit: Partial<PurchaseOrderLine> = {}): PurchaseOrderLine {
  const name = stockMockControls.items().find((item) => item.id === itemId)?.name ?? itemId;
  return {
    id: crypto.randomUUID(),
    inventoryItemId: itemId,
    itemName: name,
    ...CASE,
    qtyPurchaseUnits: qty3(qty),
    expectedUnitCost: price === null ? null : money(price),
    lineTotal: price === null ? null : lineTotalOf(qty, price),
    ...unit,
  };
}

function order(n: number, no: string, supplierId: string, status: PurchaseOrderStatus, daysAgo: number, lines: PurchaseOrderLine[]): PurchaseOrder {
  const name = supplierSeed().find((entry) => entry.id === supplierId)?.name ?? "";
  const sent = status === "draft" || status === "cancelled" ? null : at(daysAgo);
  return {
    id: id(n),
    poNo: no,
    supplierId,
    supplierName: name,
    status,
    sentAt: sent,
    note: null,
    lines,
    expectedTotal: sum(lines.map((line) => line.lineTotal ?? "0")),
    createdAt: at(daysAgo),
    updatedAt: at(daysAgo),
  };
}

const orderSeed = (): PurchaseOrder[] => [
  order(15, "PO-0013", purchasingIds.changthong, "draft", 0, [
    poLine(stockIds.syrup, "2", "100.00", { purchaseUnit: null, unitsPerPurchase: null, containerName: null, containerSize: null }),
  ]),
  order(14, "PO-0012", purchasingIds.charoenphol, "draft", 0, [poLine(stockIds.jameson, "1", "9360.00")]),
  order(13, "PO-0011", purchasingIds.charoenphol, "sent", 2, [poLine(stockIds.jameson, "1", "9360.00"), poLine(stockIds.gin, "2", "8400.00")]),
  order(12, "PO-0010", purchasingIds.charoenphol, "closed_short", 6, [poLine(stockIds.jameson, "1", "9360.00"), poLine(stockIds.gin, "1", "8400.00")]),
  order(11, "PO-0009", purchasingIds.charoenphol, "cancelled", 8, [poLine(stockIds.jameson, "1", "9360.00")]),
];

function receiptLine(itemId: string | null, description: string, qty: string | null, total: string): ReceiptLine {
  return {
    id: crypto.randomUUID(),
    inventoryItemId: itemId,
    description,
    qtyPurchaseUnits: qty === null ? null : qty3(qty),
    qtyBaseUnits: qty === null ? null : qty3(qty),
    lineTotal: money(total),
    unitCostBase: null,
    isExpense: itemId === null,
    overOrdered: false,
  };
}

interface ReceiptSeed {
  n: number;
  supplierId: string;
  daysAgo: number;
  lines: ReceiptLine[];
  pay: Pick<Receipt, "paymentMethod" | "paid" | "dueDate" | "paidAt">;
  po?: Receipt["po"];
}

function receipt(seed: ReceiptSeed): Receipt {
  const name = supplierSeed().find((entry) => entry.id === seed.supplierId)?.name ?? null;
  return {
    id: id(seed.n),
    source: seed.po ? "po" : "cash_buy",
    po: seed.po ?? null,
    supplierId: seed.supplierId,
    supplierName: name,
    receivedAt: at(seed.daysAgo),
    total: sum(seed.lines.map((line) => line.lineTotal)),
    ...seed.pay,
    cancelledAt: null,
    photoUrl: null,
    lines: seed.lines,
    createdAt: at(seed.daysAgo),
  };
}

// Newest first, the API's order.
const receiptSeed = (): Receipt[] => [
  receipt({
    n: 22,
    supplierId: purchasingIds.makro,
    daysAgo: 1,
    lines: [receiptLine(stockIds.wings, "ปีกไก่", "40", "600.00"), receiptLine(null, "น้ำแข็ง 2 ถุง", null, "120.00")],
    pay: { paymentMethod: "cash", paid: true, dueDate: null, paidAt: at(1) },
  }),
  receipt({
    n: 21,
    supplierId: purchasingIds.charoenphol,
    daysAgo: 2,
    po: { id: purchasingIds.po10, poNo: "PO-0010", status: "closed_short" },
    lines: [receiptLine(stockIds.jameson, "Jameson", "1", "9360.00"), receiptLine(stockIds.gin, "Gin", "1", "8400.00")],
    pay: { paymentMethod: "transfer", paid: false, dueDate: addDays(today(), 30), paidAt: null },
  }),
  receipt({
    n: 23,
    supplierId: purchasingIds.changthong,
    daysAgo: 14,
    lines: [receiptLine(stockIds.syrup, "Syrup", "2", "7200.00")],
    pay: { paymentMethod: "transfer", paid: false, dueDate: addDays(today(), -7), paidAt: null },
  }),
  receipt({
    n: 24,
    supplierId: purchasingIds.market,
    daysAgo: 20,
    lines: [receiptLine(null, "มะนาว 5 กก.", null, "1250.00")],
    pay: { paymentMethod: "transfer", paid: true, dueDate: null, paidAt: at(20) },
  }),
];

// BRIEF-113 P-11: reorder rows of their own keyed by stockIds (do not alter stockSeed).
const reorderSeed = (): ReorderItem[] => [
  {
    inventoryItemId: stockIds.gin,
    name: "Gin",
    category: "A",
    unit: "ml",
    containerName: "ขวด",
    containerSize: "700.000",
    purchaseUnit: null,
    unitsPerPurchase: null,
    quantityOnHand: "0.000",
    lowStockThreshold: "700.000",
    averageCost: "1.0000",
    defaultSupplierId: null,
    reason: "threshold",
    request: null,
    suggestedQty: "2.000",
  },
  {
    inventoryItemId: stockIds.jameson,
    name: "Jameson",
    category: "A",
    unit: "ml",
    containerName: "ขวด",
    containerSize: "700.000",
    purchaseUnit: "ลัง",
    unitsPerPurchase: "8400.000",
    quantityOnHand: "1120.000",
    lowStockThreshold: "1400.000",
    averageCost: "1.5000",
    defaultSupplierId: purchasingIds.charoenphol,
    reason: "threshold",
    request: null,
    suggestedQty: "1.000",
  },
  {
    inventoryItemId: stockIds.syrup,
    name: "Syrup",
    category: "B",
    unit: "ml",
    containerName: null,
    containerSize: null,
    purchaseUnit: null,
    unitsPerPurchase: null,
    quantityOnHand: "450.000",
    lowStockThreshold: "200.000",
    averageCost: "0.1000",
    defaultSupplierId: purchasingIds.changthong,
    reason: "request",
    request: { requestedAt: at(1), requestedByName: "ต้น", note: "เหลือขวดเดียว" },
    suggestedQty: "1.000",
  },
];

// ---------- state (rebuilt by resetPurchasing) ----------

let suppliers: Supplier[] | null = null;
let orders: PurchaseOrder[] | null = null;
let receipts: Receipt[] | null = null;
let reorderRows: ReorderItem[] | null = null;
const receiptByKey = new Map<string, Receipt>();
const reorderByKey = new Map<string, { body: string; result: ReorderPosResult }>();

const supplierState = () => (suppliers ??= supplierSeed());
const orderState = () => (orders ??= orderSeed());
const receiptState = () => (receipts ??= receiptSeed());
const reorderState = () => (reorderRows ??= reorderSeed());

const defaults = () => ({
  listMode: { suppliers: null, orders: null, receipts: null, reorder: null } as Record<ListScreen, ListMode>,
  pageSize: { orders: null, receipts: null } as Record<"orders" | "receipts", number | null>,
  writeDelay: 0,
  failOnce: new Set<FailOp>(),
  refuse: new Map<"supplier" | "send" | "receipt" | "cancelReceipt", Refusal>(),
  photoFail: false,
});
let controls = defaults();

export function resetPurchasing(): void {
  suppliers = null;
  orders = null;
  receipts = null;
  reorderRows = null;
  receiptByKey.clear();
  reorderByKey.clear();
  controls = defaults();
}

/** e2e handle (window.__posMock.purchasing): switches and read-back of the shared write log. */
export const purchasingMockControls = {
  control(value: PurchasingControl) {
    if (value.kind === "listMode") controls.listMode[value.screen] = value.mode;
    if (value.kind === "pageSize") controls.pageSize[value.screen] = value.value;
    if (value.kind === "writeDelay") controls.writeDelay = value.ms;
    if (value.kind === "failOnce") controls.failOnce.add(value.op);
    if (value.kind === "refuse") controls.refuse.set(value.op, value.code);
    if (value.kind === "photoFail") controls.photoFail = true;
  },
  writes: () => stockMockControls.writes(),
};

// ---------- helpers ----------

// Own helper: importing handlers.ts's json() would make an import cycle (inventory.ts note).
function json(data: unknown, status = 200, code = "", message: string | string[] = "success") {
  return HttpResponse.json({ status, code, message, data }, { status });
}

const refused = (code: Refusal) => json(null, 409, code, MESSAGES[code]);
const invalid = (messages: string[]) => json(null, 400, "VALIDATION_ERROR", messages);

/** One-shot switches: true (and cleared) when set. */
function takeFail(op: FailOp): boolean {
  return controls.failOnce.delete(op);
}

function takeRefusal(op: "supplier" | "send" | "receipt" | "cancelReceipt"): Refusal | null {
  const code = controls.refuse.get(op) ?? null;
  controls.refuse.delete(op);
  return code;
}

async function listGate(screen: ListScreen): Promise<"empty" | "error" | null> {
  const mode = controls.listMode[screen];
  if (mode === "delay") await delay(LIST_DELAY_MS);
  return mode === "delay" ? null : mode;
}

async function writeGate(): Promise<void> {
  if (controls.writeDelay > 0) await delay(controls.writeDelay);
}

/** Cursor = the last id of the page before; `limit` from the query unless a pageSize control is set. */
function page<T extends { id: string }>(rows: T[], url: URL, override: number | null) {
  const limit = override ?? Number(url.searchParams.get("limit") ?? 50);
  const cursor = url.searchParams.get("cursor");
  const start = cursor ? rows.findIndex((row) => row.id === cursor) + 1 : 0;
  const items = rows.slice(start, start + limit);
  const more = start + limit < rows.length;
  return { items, nextCursor: more ? (items.at(-1)?.id ?? null) : null };
}

const sameName = (left: string, right: string) => left.trim().toLowerCase() === right.trim().toLowerCase();
const byName = (left: Supplier, right: Supplier) => left.name.localeCompare(right.name, "th");
const supplierName = (supplierId: string | null) => supplierState().find((entry) => entry.id === supplierId)?.name ?? null;
const isOpen = (status: PurchaseOrderStatus) => status === "draft" || status === "sent";

function linesFrom(input: CreatePurchaseOrder["lines"]): PurchaseOrderLine[] {
  const items: InventoryItem[] = stockMockControls.items();
  return input.map((line) => {
    const item = items.find((entry) => entry.id === line.inventoryItemId);
    return poLine(line.inventoryItemId, line.qtyPurchaseUnits, line.expectedUnitCost, {
      itemName: item?.name ?? line.inventoryItemId,
      unit: item?.unit ?? "ml",
      containerName: item?.containerName ?? null,
      containerSize: item?.containerSize ?? null,
      purchaseUnit: item?.purchaseUnit ?? null,
      unitsPerPurchase: item?.unitsPerPurchase ?? null,
    });
  });
}

function saveOrder(next: PurchaseOrder): PurchaseOrder {
  const saved = { ...next, expectedTotal: sum(next.lines.map((line) => line.lineTotal ?? "0")), updatedAt: new Date().toISOString() };
  orders = orderState().some((entry) => entry.id === saved.id)
    ? orderState().map((entry) => (entry.id === saved.id ? saved : entry))
    : [saved, ...orderState()];
  return saved;
}

/** Board MSG: greeting, venue, PO no + date, one line per item, sign-off. */
function poMessage(po: PurchaseOrder): string {
  const contact = supplierState().find((entry) => entry.id === po.supplierId)?.contactName;
  const lines = po.lines.map((line) => {
    const word = line.purchaseUnit ?? line.containerName ?? UNIT_WORDS[line.unit];
    return `• ${line.itemName} — ${fromScaled(toScaled(line.qtyPurchaseUnits, 3) ?? BigInt(0), 3)} ${word}`;
  });
  return [`สวัสดีครับ ${contact ?? ""}`.trim(), `เดอะ ลอฟท์ บาร์ ขอสั่งของครับ (${po.poNo})`, ...lines, "ขอบคุณครับ"].join("\n");
}

function receiptFrom(input: CreateReceipt): Receipt {
  const po = input.poId ? (orderState().find((entry) => entry.id === input.poId) ?? null) : null;
  const items = stockMockControls.items();
  const supplierId = po ? po.supplierId : input.supplierId;
  const now = new Date().toISOString();
  const lines = input.lines.map((line) =>
    receiptLine(
      line.inventoryItemId,
      line.description ?? items.find((item) => item.id === line.inventoryItemId)?.name ?? "",
      line.qtyPurchaseUnits,
      line.lineTotal,
    ),
  );
  return {
    id: crypto.randomUUID(),
    source: input.source,
    po: po ? { id: po.id, poNo: po.poNo, status: po.status } : null,
    supplierId,
    supplierName: supplierName(supplierId),
    receivedAt: now,
    total: sum(lines.map((line) => line.lineTotal)),
    paymentMethod: input.paymentMethod,
    paid: input.paid,
    dueDate: input.dueDate,
    paidAt: input.paid ? now : null,
    cancelledAt: null,
    photoUrl: input.photoKey ? `${mockBucket}${input.photoKey}` : null,
    lines,
    createdAt: now,
  };
}

/** Every PO line received at least as ordered → received, else closed_short. */
function closePo(po: PurchaseOrder, input: CreateReceipt): PurchaseOrderStatus {
  const full = po.lines.every((line) => {
    const got = input.lines.find((entry) => entry.inventoryItemId === line.inventoryItemId)?.qtyPurchaseUnits ?? "0";
    return (toScaled(got, 3) ?? BigInt(0)) >= (toScaled(line.qtyPurchaseUnits, 3) ?? BigInt(0));
  });
  return full ? "received" : "closed_short";
}

function replaceReceipt(next: Receipt): Receipt {
  receipts = receiptState().map((entry) => (entry.id === next.id ? next : entry));
  return next;
}

// ---------- handlers ----------

const supplierHandlers = [
  http.get("*/api/purchasing/suppliers", async () => {
    const mode = await listGate("suppliers");
    if (mode === "error") return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
    if (mode === "empty") return json([]);
    return json(supplierState().filter((entry) => entry.isActive).sort(byName));
  }),
  http.post("*/api/purchasing/suppliers", async ({ request }) => {
    const body = await request.json();
    logWrite(request, body);
    await writeGate();
    const parsed = CreateSupplierSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const refusal = takeRefusal("supplier");
    if (refusal) return refused(refusal);
    if (supplierState().some((entry) => entry.isActive && sameName(entry.name, parsed.data.name))) return refused("SUPPLIER_NAME_TAKEN");
    const now = new Date().toISOString();
    const created: Supplier = { id: crypto.randomUUID(), ...parsed.data, isActive: true, createdAt: now, updatedAt: now };
    suppliers = [...supplierState(), created];
    return json(created, 201);
  }),
  http.patch("*/api/purchasing/suppliers/:id", async ({ request, params }) => {
    const body = await request.json();
    logWrite(request, body);
    await writeGate();
    const found = supplierState().find((entry) => entry.id === params.id);
    if (!found) return json(null, 404, "NOT_FOUND", "ไม่พบผู้ขาย");
    const parsed = UpdateSupplierSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const refusal = takeRefusal("supplier");
    if (refusal) return refused(refusal);
    if (supplierState().some((entry) => entry.isActive && entry.id !== found.id && sameName(entry.name, parsed.data.name))) {
      return refused("SUPPLIER_NAME_TAKEN");
    }
    const next: Supplier = { ...found, ...parsed.data, updatedAt: new Date().toISOString() };
    suppliers = supplierState().map((entry) => (entry.id === found.id ? next : entry));
    return json(next);
  }),
  http.post("*/api/purchasing/suppliers/:id/archive", async ({ request, params }) => {
    logWrite(request, null);
    await writeGate();
    const found = supplierState().find((entry) => entry.id === params.id);
    if (!found) return json(null, 404, "NOT_FOUND", "ไม่พบผู้ขาย");
    const next = { ...found, isActive: false };
    suppliers = supplierState().map((entry) => (entry.id === found.id ? next : entry));
    return json(next);
  }),
];

const STATUSES: PurchaseOrderStatus[] = ["draft", "sent", "received", "closed_short", "cancelled"];

const orderHandlers = [
  http.get("*/api/purchasing/orders", async ({ request }) => {
    const mode = await listGate("orders");
    if (mode === "error") return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
    const all = mode === "empty" ? [] : orderState();
    const url = new URL(request.url);
    const status = url.searchParams.get("status");
    const rows = status ? all.filter((entry) => entry.status === status) : all;
    const counts = Object.fromEntries(STATUSES.map((value) => [value, all.filter((entry) => entry.status === value).length]));
    return json({ ...page(rows, url, controls.pageSize.orders), counts: { all: all.length, ...counts } });
  }),
  http.post("*/api/purchasing/orders", async ({ request }) => {
    const body = await request.json();
    logWrite(request, body);
    await writeGate();
    const parsed = CreatePurchaseOrderSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const number = 9 + orderState().length;
    const now = new Date().toISOString();
    const created = saveOrder({
      id: crypto.randomUUID(),
      poNo: `PO-${String(number).padStart(4, "0")}`,
      supplierId: parsed.data.supplierId,
      supplierName: supplierName(parsed.data.supplierId) ?? "",
      status: "draft",
      sentAt: null,
      note: parsed.data.note,
      lines: linesFrom(parsed.data.lines),
      expectedTotal: "0.00",
      createdAt: now,
      updatedAt: now,
    });
    return json(created, 201);
  }),
  http.patch("*/api/purchasing/orders/:id", async ({ request, params }) => {
    const body = await request.json();
    logWrite(request, body);
    await writeGate();
    const found = orderState().find((entry) => entry.id === params.id);
    if (!found) return json(null, 404, "NOT_FOUND", "ไม่พบใบสั่งซื้อ");
    if (!isOpen(found.status)) return refused("PO_NOT_OPEN");
    const parsed = CreatePurchaseOrderSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    return json(saveOrder({ ...found, note: parsed.data.note, lines: linesFrom(parsed.data.lines) }));
  }),
  http.post("*/api/purchasing/orders/:id/:action", async ({ request, params }) => {
    logWrite(request, null);
    await writeGate();
    const found = orderState().find((entry) => entry.id === params.id);
    if (!found) return json(null, 404, "NOT_FOUND", "ไม่พบใบสั่งซื้อ");
    if (params.action === "send") {
      if (takeFail("send")) return HttpResponse.error();
      const refusal = takeRefusal("send");
      if (refusal || !isOpen(found.status)) return refused(refusal ?? "PO_NOT_OPEN");
      const sent = found.status === "sent" ? found : saveOrder({ ...found, status: "sent", sentAt: new Date().toISOString() });
      return json({ order: sent, message: poMessage(sent) });
    }
    if (params.action === "unsend") {
      if (!isOpen(found.status)) return refused("PO_NOT_OPEN");
      return json(saveOrder({ ...found, status: "draft", sentAt: null }));
    }
    if (!isOpen(found.status)) return refused("PO_NOT_OPEN");
    return json(saveOrder({ ...found, status: "cancelled" }));
  }),
];

const receiptHandlers = [
  http.get("*/api/purchasing/receipts", async ({ request }) => {
    const mode = await listGate("receipts");
    if (mode === "error") return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
    const all = mode === "empty" ? [] : receiptState();
    const url = new URL(request.url);
    const paid = url.searchParams.get("paid");
    const rows = paid === null ? all : all.filter((entry) => entry.cancelledAt === null && String(entry.paid) === paid);
    const unpaid = all.filter((entry) => !entry.paid && entry.cancelledAt === null);
    const overdue = unpaid.filter((entry) => entry.dueDate !== null && entry.dueDate < today());
    return json({ ...page(rows, url, controls.pageSize.receipts), counts: { all: all.length, unpaid: unpaid.length, overdue: overdue.length } });
  }),
  http.post("*/api/purchasing/receipts/image-upload-url", async ({ request }) => {
    const parsed = CreateImageUploadUrlSchema.safeParse(await request.json());
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    if (controls.photoFail) return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
    const { contentType } = parsed.data;
    const key = `tmp/${crypto.randomUUID()}.${contentType === "image/png" ? "png" : "jpg"}`;
    return json({ url: mockBucket, fields: { key, "Content-Type": contentType }, key, expiresAt: new Date(Date.now() + 600_000).toISOString() });
  }),
  http.post("*/api/purchasing/receipts", async ({ request }) => {
    const body = await request.json();
    logWrite(request, body);
    await writeGate();
    if (takeFail("receipt")) return HttpResponse.error();
    const parsed = CreateReceiptSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const replay = receiptByKey.get(parsed.data.clientKey);
    if (replay) return json(replay, 201);
    const refusal = takeRefusal("receipt");
    if (refusal) return refused(refusal);
    const po = parsed.data.poId ? orderState().find((entry) => entry.id === parsed.data.poId) : undefined;
    if (parsed.data.poId && (!po || !isOpen(po.status))) return refused("PO_NOT_OPEN");
    if (po) saveOrder({ ...po, status: closePo(po, parsed.data), sentAt: po.sentAt ?? new Date().toISOString() });
    const created = receiptFrom(parsed.data);
    receipts = [created, ...receiptState()];
    receiptByKey.set(parsed.data.clientKey, created);
    return json(created, 201);
  }),
  http.post("*/api/purchasing/receipts/:id/mark-paid", async ({ request, params }) => {
    const body = await request.json();
    logWrite(request, body);
    await writeGate();
    if (takeFail("markPaid")) return HttpResponse.error();
    const found = receiptState().find((entry) => entry.id === params.id);
    if (!found) return json(null, 404, "NOT_FOUND", "ไม่พบใบรับของ");
    const parsed = MarkReceiptPaidSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    if (found.paid) return json(found);
    return json(replaceReceipt({ ...found, paid: true, paidAt: parsed.data.paidAt ?? new Date().toISOString() }));
  }),
  http.post("*/api/purchasing/receipts/:id/cancel", async ({ request, params }) => {
    logWrite(request, null);
    await writeGate();
    const found = receiptState().find((entry) => entry.id === params.id);
    if (!found) return json(null, 404, "NOT_FOUND", "ไม่พบใบรับของ");
    const refusal = takeRefusal("cancelReceipt");
    if (refusal) return refused(refusal);
    if (found.cancelledAt !== null) return json(found);
    const po = found.po ? orderState().find((entry) => entry.id === found.po?.id) : undefined;
    if (po) saveOrder({ ...po, status: "sent" });
    return json(replaceReceipt({ ...found, cancelledAt: new Date().toISOString(), po: found.po ? { ...found.po, status: "sent" } : null }));
  }),
];

const reorderHandlers = [
  http.get("*/api/purchasing/reorder", async () => {
    const mode = await listGate("reorder");
    if (mode === "error") return json(null, 500, "INTERNAL_ERROR", "เกิดข้อผิดพลาด");
    if (mode === "empty") return json({ items: [] });
    return json({ items: [...reorderState()].sort((a, b) => a.name.localeCompare(b.name, "th")) });
  }),
  http.post("*/api/purchasing/reorder/po", async ({ request }) => {
    const body = await request.json();
    logWrite(request, body);
    await writeGate();
    if (takeFail("reorder")) return HttpResponse.error();
    const key = request.headers.get("idempotency-key");
    if (!key) return invalid(["ต้องมี Idempotency-Key"]);
    const parsed = CreateReorderPosSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const serialized = JSON.stringify(parsed.data);
    const replay = reorderByKey.get(key);
    if (replay) {
      if (replay.body !== serialized) return json(null, 409, "IDEMPOTENCY_KEY_REUSED", "ใช้คีย์นี้กับคำขออื่นแล้ว");
      return json(replay.result, 201);
    }
    const activeSuppliers = new Map(supplierState().filter((s) => s.isActive).map((s) => [s.id, s]));
    const rowsById = new Map(reorderState().map((row) => [row.inventoryItemId, row]));
    const grouped = new Map<string, { supplier: Supplier; lines: CreatePurchaseOrder["lines"] }>();
    const unassigned: string[] = [];
    const alreadyOrdered: string[] = [];
    for (const line of parsed.data.lines) {
      const row = rowsById.get(line.inventoryItemId);
      if (!row) {
        alreadyOrdered.push(line.inventoryItemId);
        continue;
      }
      const supplier = row.defaultSupplierId ? activeSuppliers.get(row.defaultSupplierId) : undefined;
      if (!supplier) {
        unassigned.push(line.inventoryItemId);
        continue;
      }
      const bucket = grouped.get(supplier.id);
      if (bucket) bucket.lines.push(line);
      else grouped.set(supplier.id, { supplier, lines: [line] });
    }
    const createdOrders: PurchaseOrder[] = [];
    const orderedIds = new Set<string>();
    for (const group of [...grouped.values()].sort((a, b) => byName(a.supplier, b.supplier))) {
      const number = 9 + orderState().length;
      const now = new Date().toISOString();
      const poLines = group.lines.map((line) => {
        const row = rowsById.get(line.inventoryItemId);
        orderedIds.add(line.inventoryItemId);
        return poLine(line.inventoryItemId, line.qtyPurchaseUnits, line.expectedUnitCost, {
          itemName: row?.name ?? line.inventoryItemId,
          unit: row?.unit ?? "ml",
          containerName: row?.containerName ?? null,
          containerSize: row?.containerSize ?? null,
          purchaseUnit: row?.purchaseUnit ?? null,
          unitsPerPurchase: row?.unitsPerPurchase ?? null,
        });
      });
      createdOrders.push(
        saveOrder({
          id: crypto.randomUUID(),
          poNo: `PO-${String(number).padStart(4, "0")}`,
          supplierId: group.supplier.id,
          supplierName: group.supplier.name,
          status: "draft",
          sentAt: null,
          note: null,
          lines: poLines,
          expectedTotal: "0.00",
          createdAt: now,
          updatedAt: now,
        }),
      );
    }
    reorderRows = reorderState().filter((row) => !orderedIds.has(row.inventoryItemId));
    const result: ReorderPosResult = { orders: createdOrders, unassigned, alreadyOrdered };
    reorderByKey.set(key, { body: serialized, result });
    return json(result, 201);
  }),
  http.put("*/api/purchasing/reorder/items/:itemId/supplier", async ({ request, params }) => {
    const body = await request.json();
    logWrite(request, body);
    await writeGate();
    if (takeFail("setSupplier")) return HttpResponse.error();
    const parsed = SetDefaultSupplierSchema.safeParse(body);
    if (!parsed.success) return invalid(parsed.error.issues.map((issue) => issue.message));
    const itemId = String(params.itemId);
    const found = reorderState().find((row) => row.inventoryItemId === itemId);
    if (!found) return invalid(["สินค้าไม่พบหรือปิดใช้งานแล้ว"]);
    const supplier = supplierState().find((entry) => entry.id === parsed.data.supplierId && entry.isActive);
    if (!supplier) return invalid(["ผู้ขายไม่พบหรือปิดใช้งานแล้ว"]);
    reorderRows = reorderState().map((row) =>
      row.inventoryItemId === itemId ? { ...row, defaultSupplierId: supplier.id } : row,
    );
    return json({ inventoryItemId: itemId, defaultSupplierId: supplier.id });
  }),
];

export const purchasingHandlers = [...supplierHandlers, ...orderHandlers, ...receiptHandlers, ...reorderHandlers];
