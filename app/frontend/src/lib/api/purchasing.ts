import {
  ImageUploadUrlSchema,
  PurchaseOrderListSchema,
  PurchaseOrderSchema,
  ReceiptListSchema,
  ReceiptSchema,
  SendPurchaseOrderResultSchema,
  SupplierListSchema,
  SupplierSchema,
  type CreatePurchaseOrder,
  type CreateReceipt,
  type CreateSupplier,
  type ImageContentType,
  type MarkReceiptPaid,
  type PurchaseOrder,
  type PurchaseOrderStatus,
  type UpdatePurchaseOrder,
  type UpdateSupplier,
} from "@bar/contracts";
import { apiGet, apiPatch, apiPost } from "./client";

// BRIEF-107 P-2: one wrapper per purchasing endpoint (BRIEF-091 / 098 / 104), each answer parsed with its contract.

function search(params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined) query.set(key, String(value));
  const text = query.toString();
  return text ? `?${text}` : "";
}

/** Active suppliers, ordered by name. */
export function getSuppliers() {
  return apiGet("/purchasing/suppliers", SupplierListSchema);
}

export function createSupplier(body: CreateSupplier) {
  return apiPost("/purchasing/suppliers", body, SupplierSchema);
}

export function updateSupplier(id: string, body: UpdateSupplier) {
  return apiPatch(`/purchasing/suppliers/${id}`, body, SupplierSchema);
}

export function archiveSupplier(id: string) {
  return apiPost(`/purchasing/suppliers/${id}/archive`, undefined, SupplierSchema);
}

export interface PurchaseOrderQuery {
  status?: PurchaseOrderStatus;
  cursor?: string;
  limit?: number;
}

export function getPurchaseOrders(query: PurchaseOrderQuery = {}) {
  return apiGet(`/purchasing/orders${search({ status: query.status, cursor: query.cursor, limit: query.limit })}`, PurchaseOrderListSchema);
}

/** There is no GET /purchasing/orders/:id: page the list (100 a page) until the id turns up or the pages run out. */
export async function findPurchaseOrder(id: string): Promise<PurchaseOrder | null> {
  let cursor: string | undefined;
  do {
    const page = await getPurchaseOrders({ limit: 100, cursor });
    const found = page.items.find((order) => order.id === id);
    if (found) return found;
    cursor = page.nextCursor ?? undefined;
  } while (cursor !== undefined);
  return null;
}

export function createPurchaseOrder(body: CreatePurchaseOrder) {
  return apiPost("/purchasing/orders", body, PurchaseOrderSchema);
}

export function updatePurchaseOrder(id: string, body: UpdatePurchaseOrder) {
  return apiPatch(`/purchasing/orders/${id}`, body, PurchaseOrderSchema);
}

/** draft → sent; on a sent PO the server answers with the same message again. */
export function sendPurchaseOrder(id: string) {
  return apiPost(`/purchasing/orders/${id}/send`, undefined, SendPurchaseOrderResultSchema);
}

export function unsendPurchaseOrder(id: string) {
  return apiPost(`/purchasing/orders/${id}/unsend`, undefined, PurchaseOrderSchema);
}

export function cancelPurchaseOrder(id: string) {
  return apiPost(`/purchasing/orders/${id}/cancel`, undefined, PurchaseOrderSchema);
}

export function createReceiptImageUploadUrl(contentType: ImageContentType) {
  return apiPost("/purchasing/receipts/image-upload-url", { contentType }, ImageUploadUrlSchema);
}

/** The body's clientKey makes a repeat of one form one receipt (BRIEF-098). */
export function createReceipt(body: CreateReceipt) {
  return apiPost("/purchasing/receipts", body, ReceiptSchema);
}

export interface ReceiptQuery {
  paid?: "true" | "false";
  cursor?: string;
  limit?: number;
}

export function getReceipts(query: ReceiptQuery = {}) {
  return apiGet(`/purchasing/receipts${search({ paid: query.paid, cursor: query.cursor, limit: query.limit })}`, ReceiptListSchema);
}

export function markReceiptPaid(id: string, body: MarkReceiptPaid) {
  return apiPost(`/purchasing/receipts/${id}/mark-paid`, body, ReceiptSchema);
}

export function cancelReceipt(id: string) {
  return apiPost(`/purchasing/receipts/${id}/cancel`, undefined, ReceiptSchema);
}
