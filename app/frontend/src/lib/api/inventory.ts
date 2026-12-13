import {
  ContainerOpenResultSchema,
  InventoryTransactionListSchema,
  StockCountCurrentSchema,
  StockCountResultSchema,
  StockCountVarianceSchema,
  StockCountDraftSchema,
  StockOverrideListSchema,
  StockOverrideRowListSchema,
  StockOverrideRowSchema,
  type CheckStockOverride,
  type CreateStockOverrideRequest,
  type InventoryTransactionQuery,
  type PutStockCount,
  InventoryItemListSchema,
  InventoryItemSchema,
  LossExplanationSchema,
  StockAdjustmentResultSchema,
  StockLossDetailSchema,
  StockLossListSchema,
  UndoOpenResultSchema,
  type CreateInventoryItem,
  type CreateLossExplanation,
  type CreateStockAdjustment,
  type StockLossQuery,
  type UpdateInventoryItem,
} from "@bar/contracts";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "./client";

// Active items ordered by name, at most 500 (no cursor). The list filters on the client (BRIEF-099 P-4).
// BRIEF-102 P-2: averageCost is absent for callers without inventory:manage; every item carries sinceOpen.
export function getInventoryItems() {
  return apiGet("/inventory/items", InventoryItemListSchema);
}

export function createInventoryItem(body: CreateInventoryItem, idempotencyKey: string) {
  return apiPost("/inventory/items", body, InventoryItemSchema, { idempotencyKey });
}

export function updateInventoryItem(id: string, body: UpdateInventoryItem) {
  return apiPatch(`/inventory/items/${id}`, body, InventoryItemSchema);
}

export function archiveInventoryItem(id: string) {
  return apiPost(`/inventory/items/${id}/archive`, undefined, InventoryItemSchema);
}

/** BRIEF-094 P-1: one clientKey per tap; the same key again returns the same open. */
export function openContainer(id: string, clientKey: string) {
  return apiPost(`/inventory/items/${id}/open`, { clientKey }, ContainerOpenResultSchema);
}

/** BRIEF-094 P-4: only the opener, within 5 s, while it is still the item's latest open. */
export function undoContainerOpen(openId: string) {
  return apiDelete(`/inventory/opens/${openId}`, UndoOpenResultSchema);
}

function lossQuery(query: StockLossQuery): string {
  const params = new URLSearchParams();
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.flagged) params.set("flagged", query.flagged);
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** BRIEF-094 P-6: no from / to → the server's last 7 business days. */
export function getStockLoss(query: StockLossQuery) {
  return apiGet(`/inventory/loss${lossQuery(query)}`, StockLossListSchema);
}

export function getItemLoss(id: string, query: StockLossQuery) {
  return apiGet(`/inventory/items/${id}/loss${lossQuery({ from: query.from, to: query.to })}`, StockLossDetailSchema);
}

/** BRIEF-094 P-7: one Idempotency-Key per open drawer, reused on a retry. */
export function explainLoss(openId: string, body: CreateLossExplanation, idempotencyKey: string) {
  return apiPost(`/inventory/opens/${openId}/explanations`, body, LossExplanationSchema, { idempotencyKey });
}

/** BRIEF-094 P-8: the body's clientKey makes a repeat of one form one row. */
export function adjustStock(id: string, body: CreateStockAdjustment) {
  return apiPost(`/inventory/items/${id}/adjustments`, body, StockAdjustmentResultSchema);
}

/** BRIEF-090 / BRIEF-114: override derived out-of-stock ("ยังมีของ") per ingredient (DR-056). */
export function createStockOverride(body: CreateStockOverrideRequest) {
  return apiPost("/inventory/overrides", body, StockOverrideListSchema);
}

/** BRIEF-108 P-1: every claim, newest first, at most 200 (no cursor). */
export function getStockOverrides() {
  return apiGet("/inventory/overrides", StockOverrideRowListSchema);
}

/** BRIEF-108 P-2: idempotent — an already checked row comes back unchanged. A blank note is sent as {}. */
export function checkStockOverride(id: string, body: CheckStockOverride) {
  return apiPost(`/inventory/overrides/${id}/check`, body, StockOverrideRowSchema);
}

/** BRIEF-096 P-2: the draft (blind), the submitted variance, or null. */
export function getCurrentCount() {
  return apiGet("/inventory/counts/current", StockCountCurrentSchema);
}

/** BRIEF-096 P-1: replaces the draft's whole line set. */
export function putCurrentCount(body: PutStockCount) {
  return apiPut("/inventory/counts/current", body, StockCountDraftSchema);
}

export function submitCurrentCount() {
  return apiPost("/inventory/counts/current/submit", undefined, StockCountVarianceSchema);
}

export function confirmCount(id: string) {
  return apiPost(`/inventory/counts/${id}/confirm`, undefined, StockCountResultSchema);
}

/** BRIEF-094 P-9: 50 a page, newest first; pass nextCursor back as cursor. */
export function getStockTransactions(query: InventoryTransactionQuery) {
  const params = new URLSearchParams();
  if (query.itemId) params.set("itemId", query.itemId);
  if (query.type) params.set("type", query.type);
  if (query.cursor) params.set("cursor", query.cursor);
  const text = params.toString();
  return apiGet(`/inventory/transactions${text ? `?${text}` : ""}`, InventoryTransactionListSchema);
}
