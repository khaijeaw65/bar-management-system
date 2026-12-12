import type { InvCategory, InventoryUnit } from '@bar/contracts';

export const REORDER_LIST_LIMIT = 500;

// Shared between list() and readLineStates() so both apply the exact same open-PO rule (P-2, P-4).
export const OPEN_PO_EXISTS_SQL = `EXISTS (
  SELECT 1
  FROM purchase_order_line pol
  JOIN purchase_order po ON po.id = pol.po_id
  WHERE pol.inventory_item_id = i.id
    AND po.status IN ('draft', 'sent')
)`;

// BRIEF-113 P-4: serialise concurrent reorder PO creations before reading line state.
export const LOCK_REORDER_PO_SQL = `SELECT pg_advisory_xact_lock(hashtextextended('purchasing:reorder-po', 0))`;

// BRIEF-113 P-2: active items at/below threshold or <= 0 (category <> C), or with an open restock_request,
// excluding items already on a draft or sent PO. LATERAL LIMIT 1 prevents duplicate rows per item.
export const REORDER_LIST_SQL = `
  SELECT
    i.id AS "inventoryItemId",
    i.name,
    i.category,
    i.unit,
    i.container_name AS "containerName",
    i.container_size::numeric(12,3)::text AS "containerSize",
    i.purchase_unit AS "purchaseUnit",
    i.units_per_purchase::numeric(12,3)::text AS "unitsPerPurchase",
    i.quantity_on_hand::numeric(12,3)::text AS "quantityOnHand",
    i.low_stock_threshold::numeric(12,3)::text AS "lowStockThreshold",
    i.average_cost::numeric(12,4)::text AS "averageCost",
    i.default_supplier_id AS "defaultSupplierId",
    s.name AS "defaultSupplierName",
    COALESCE(s.is_active, FALSE) AS "defaultSupplierActive",
    rr.created_at AS "requestedAt",
    rr.requested_by_name AS "requestedByName",
    rr.notes AS "requestNote"
  FROM inventory_item i
  LEFT JOIN supplier s ON s.id = i.default_supplier_id
  LEFT JOIN LATERAL (
    SELECT r.id, r.created_at, r.notes, u.display_name AS requested_by_name
    FROM restock_request r
    LEFT JOIN staff_user u ON u.id = r.created_by
    WHERE r.inventory_item_id = i.id
      AND r.status IN ('pending', 'acknowledged')
    ORDER BY r.created_at DESC, r.id DESC
    LIMIT 1
  ) rr ON TRUE
  WHERE i.is_active = TRUE
    AND (
      (
        i.category <> 'C'
        AND (
          (i.low_stock_threshold IS NOT NULL AND i.quantity_on_hand <= i.low_stock_threshold)
          OR i.quantity_on_hand <= 0
        )
      )
      OR rr.id IS NOT NULL
    )
    AND NOT ${OPEN_PO_EXISTS_SQL}
  ORDER BY LOWER(i.name) ASC, i.id ASC
  LIMIT ${REORDER_LIST_LIMIT}
`;

// BRIEF-113 P-4 step (2): lock requested inventory items in id order first so later FK checks reuse locks.
export const LOCK_REORDER_ITEMS_SQL = `
  SELECT
    i.id AS "inventoryItemId",
    i.is_active AS "isActive",
    i.default_supplier_id AS "defaultSupplierId",
    ${OPEN_PO_EXISTS_SQL} AS "hasOpenPo"
  FROM inventory_item i
  WHERE i.id = ANY($1::uuid[])
  ORDER BY i.id ASC
  FOR KEY SHARE OF i
`;

// Lock referenced suppliers in id order (separate query: Postgres forbids FOR KEY SHARE on an outer join's nullable side).
export const LOCK_REORDER_SUPPLIERS_SQL = `
  SELECT
    s.id,
    s.name,
    s.is_active AS "isActive"
  FROM supplier s
  WHERE s.id = ANY($1::uuid[])
  ORDER BY s.id ASC
  FOR KEY SHARE
`;

export interface IReorderRawRow {
  inventoryItemId: string;
  name: string;
  category: InvCategory;
  unit: InventoryUnit;
  containerName: string | null;
  containerSize: string | null;
  purchaseUnit: string | null;
  unitsPerPurchase: string | null;
  quantityOnHand: string;
  lowStockThreshold: string | null;
  averageCost: string | null;
  defaultSupplierId: string | null;
  defaultSupplierName: string | null;
  defaultSupplierActive: boolean;
  requestedAt: Date | string | null;
  requestedByName: string | null;
  requestNote: string | null;
}

export interface ILockedReorderItemRow {
  inventoryItemId: string;
  isActive: boolean;
  defaultSupplierId: string | null;
  hasOpenPo: boolean;
}

export interface ILockedSupplierRow {
  id: string;
  name: string;
  isActive: boolean;
}
