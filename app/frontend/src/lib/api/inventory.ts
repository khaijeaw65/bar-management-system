import {
  InventoryItemListSchema,
  InventoryItemSchema,
  type CreateInventoryItem,
  type UpdateInventoryItem,
} from "@bar/contracts";
import { apiGet, apiPatch, apiPost } from "./client";

// Active items ordered by name, at most 500 (no cursor). The list filters on the client (BRIEF-099 P-4).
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
