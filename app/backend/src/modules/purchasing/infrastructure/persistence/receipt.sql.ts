import type { PurchaseOrderStatus, ReceiptPaymentMethod, ReceiptSource } from '@bar/contracts';
import { QueryFailedError } from 'typeorm';

export const RECEIPT_CLIENT_KEY_INDEX = 'stock_receipt_client_key_key';

const RECEIPT_HEADER_SELECT = `
  SELECT
    r.id,
    r.client_key AS "clientKey",
    r.source,
    r.po_id AS "poId",
    p.po_no AS "poNo",
    p.status AS "poStatus",
    r.supplier_id AS "supplierId",
    s.name AS "supplierName",
    r.received_at AS "receivedAt",
    r.total,
    r.payment_method AS "paymentMethod",
    r.paid,
    r.due_date::text AS "dueDate",
    r.paid_at AS "paidAt",
    r.photo_key AS "photoKey",
    r.created_at AS "createdAt"
  FROM stock_receipt r
  LEFT JOIN purchase_order p ON p.id = r.po_id
  LEFT JOIN supplier s ON s.id = r.supplier_id
`;

export const FIND_RECEIPT_BY_ID_SQL = `${RECEIPT_HEADER_SELECT} WHERE r.id = $1`;

export const FIND_RECEIPT_BY_CLIENT_KEY_SQL = `${RECEIPT_HEADER_SELECT} WHERE r.client_key = $1`;

export interface IReceiptHeaderRow {
  id: string;
  clientKey: string;
  source: ReceiptSource;
  poId: string | null;
  poNo: string | null;
  poStatus: PurchaseOrderStatus | null;
  supplierId: string | null;
  supplierName: string | null;
  receivedAt: Date | string;
  total: string;
  paymentMethod: ReceiptPaymentMethod;
  paid: boolean;
  dueDate: string | null;
  paidAt: Date | string | null;
  photoKey: string | null;
  createdAt: Date | string;
}

/** NEST-52: only 23505 on stock_receipt_client_key_key maps to ReceiptKeyTakenError. */
export function isReceiptClientKeyCollision(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driver = error.driverError as { code?: string; constraint?: string };
  return driver.code === '23505' && driver.constraint === RECEIPT_CLIENT_KEY_INDEX;
}
