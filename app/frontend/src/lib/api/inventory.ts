import {
  ContainerOpenResultSchema,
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
import { apiDelete, apiGet, apiPatch, apiPost } from "./client";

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
