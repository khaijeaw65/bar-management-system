import {
  ContainerOpenResultSchema,
  InventoryItemListSchema,
  InventoryItemSchema,
  UndoOpenResultSchema,
  type CreateInventoryItem,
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
