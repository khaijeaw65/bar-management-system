import type { PurchaseOrderStatus, ReceiptListQuery, ReceiptPaymentMethod, ReceiptSource } from '@bar/contracts';
import { QueryFailedError } from 'typeorm';
import type { IReceiptLineRecord, IReceiptPoSummary, IReceiptView } from '../../domain/receipt.types.js';
import type { StockReceiptLineEntity } from './stock-receipt-line.entity.js';

export const RECEIPT_CLIENT_KEY_INDEX = 'stock_receipt_client_key_key';

export const RECEIPT_HEADER_SELECT = `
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
    r.cancelled_at AS "cancelledAt",
    r.photo_key AS "photoKey",
    r.created_at AS "createdAt"
  FROM stock_receipt r
  LEFT JOIN purchase_order p ON p.id = r.po_id
  LEFT JOIN supplier s ON s.id = r.supplier_id
`;

export const FIND_RECEIPT_BY_ID_SQL = `${RECEIPT_HEADER_SELECT} WHERE r.id = $1`;

export const FIND_RECEIPT_BY_CLIENT_KEY_SQL = `${RECEIPT_HEADER_SELECT} WHERE r.client_key = $1`;

export const HAS_LATER_ACTIVE_RECEIPT_SQL = `
  SELECT EXISTS (
    SELECT 1
    FROM stock_receipt r
    JOIN stock_receipt_line l ON l.receipt_id = r.id
    WHERE r.id <> $1
      AND r.cancelled_at IS NULL
      AND l.inventory_item_id = ANY($2::uuid[])
      AND r.received_at >= (SELECT target.received_at FROM stock_receipt target WHERE target.id = $1)
  ) AS blocked
`;

export const RECEIPT_COUNTS_SQL = `
  SELECT
    COUNT(*)::int AS "all",
    COUNT(*) FILTER (WHERE paid = false AND cancelled_at IS NULL)::int AS "unpaid",
    COUNT(*) FILTER (
      WHERE paid = false
        AND cancelled_at IS NULL
        AND due_date < (NOW() AT TIME ZONE 'Asia/Bangkok')::date
    )::int AS "overdue"
  FROM stock_receipt
`;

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
  cancelledAt: Date | string | null;
  photoKey: string | null;
  createdAt: Date | string;
}

export function buildReceiptListSql(query: ReceiptListQuery): { sql: string; params: unknown[] } {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (query.paid !== undefined) {
    params.push(query.paid === 'true');
    conditions.push(`r.paid = $${params.length}`);
    conditions.push('r.cancelled_at IS NULL');
  }
  if (query.from) {
    params.push(query.from);
    conditions.push(`(r.received_at AT TIME ZONE 'Asia/Bangkok')::date >= $${params.length}::date`);
  }
  if (query.to) {
    params.push(query.to);
    conditions.push(`(r.received_at AT TIME ZONE 'Asia/Bangkok')::date <= $${params.length}::date`);
  }
  if (query.cursor) {
    params.push(query.cursor);
    conditions.push(
      `(r.received_at, r.id) < (SELECT sub.received_at, sub.id FROM stock_receipt sub WHERE sub.id = $${params.length})`,
    );
  }

  params.push(query.limit + 1);
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `${RECEIPT_HEADER_SELECT} ${whereClause} ORDER BY r.received_at DESC, r.id DESC LIMIT $${params.length}`;
  return { sql, params };
}

export function toReceiptLineRecord(row: StockReceiptLineEntity): IReceiptLineRecord {
  return {
    id: row.id,
    receiptId: row.receiptId,
    lineNo: row.lineNo,
    inventoryItemId: row.inventoryItemId,
    description: row.description,
    qtyPurchaseUnits: row.qtyPurchaseUnits,
    qtyBaseUnits: row.qtyBaseUnits,
    lineTotal: row.lineTotal,
    unitCostBase: row.unitCostBase,
    isExpense: row.isExpense,
    overOrdered: row.overOrdered,
  };
}

export function toReceiptView(header: IReceiptHeaderRow, lines: IReceiptLineRecord[]): IReceiptView {
  return {
    id: header.id,
    clientKey: header.clientKey,
    source: header.source,
    po: toPoSummary(header),
    supplierId: header.supplierId,
    supplierName: header.supplierName,
    receivedAt: toDate(header.receivedAt),
    total: header.total,
    paymentMethod: header.paymentMethod,
    paid: header.paid,
    dueDate: header.dueDate,
    paidAt: header.paidAt !== null ? toDate(header.paidAt) : null,
    cancelledAt: header.cancelledAt !== null ? toDate(header.cancelledAt) : null,
    photoKey: header.photoKey,
    lines,
    createdAt: toDate(header.createdAt),
  };
}

function toPoSummary(header: IReceiptHeaderRow): IReceiptPoSummary | null {
  if (header.poId === null) return null;
  if (header.poNo === null || header.poStatus === null) {
    throw new Error(`Receipt ${header.id} references missing PO ${header.poId}`);
  }
  return {
    id: header.poId,
    poNo: header.poNo,
    status: header.poStatus,
  };
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

/** NEST-52: only 23505 on stock_receipt_client_key_key maps to ReceiptKeyTakenError. */
export function isReceiptClientKeyCollision(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driver = error.driverError as { code?: string; constraint?: string };
  return driver.code === '23505' && driver.constraint === RECEIPT_CLIENT_KEY_INDEX;
}
