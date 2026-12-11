import { STOCK_COUNT_MAX_LINES } from '@bar/contracts';

// BRIEF-096 P-3: one open count at a time — every count write queues here first (precedent recipe.sql.ts).
export const LOCK_COUNTS_SQL = `SELECT pg_advisory_xact_lock(hashtextextended('stock-count', 0))`;

// P-1: countable = category A / B and active; anything else in the list (unknown included) is returned.
export const FIND_UNCOUNTABLE_SQL = `
  SELECT p.id
  FROM unnest($1::uuid[]) AS p(id)
  LEFT JOIN inventory_item i ON i.id = p.id AND i.is_active = TRUE AND i.category IN ('A', 'B')
  WHERE i.id IS NULL`;

export const FIND_DRAFT_LINES_SQL = `
  SELECT l.inventory_item_id AS "inventoryItemId", i.name, i.unit, l.counted_qty::text AS "countedQty"
  FROM stock_count_line l JOIN inventory_item i ON i.id = l.inventory_item_id
  WHERE l.count_id = $1
  ORDER BY i.name ASC, i.id ASC
  LIMIT ${STOCK_COUNT_MAX_LINES}`;

// P-4: live average cost until confirm; the frozen system qty from the line.
export const FIND_VARIANCE_LINES_SQL = `
  SELECT l.inventory_item_id AS "inventoryItemId", i.name, i.unit,
         l.counted_qty::text AS "countedQty", l.system_qty::text AS "systemQty",
         i.average_cost::text AS "averageCost"
  FROM stock_count_line l JOIN inventory_item i ON i.id = l.inventory_item_id
  WHERE l.count_id = $1 AND l.counted_qty IS NOT NULL
  ORDER BY i.name ASC, i.id ASC
  LIMIT ${STOCK_COUNT_MAX_LINES}`;

export const FREEZE_SYSTEM_QTY_SQL = `
  UPDATE stock_count_line l
  SET system_qty = f.system_qty
  FROM unnest($2::uuid[], $3::numeric[]) AS f(inventory_item_id, system_qty)
  WHERE l.count_id = $1 AND l.inventory_item_id = f.inventory_item_id`;

export const FIND_LEDGER_ROWS_SQL = `
  SELECT delta_quantity::text AS "deltaQuantity", unit_cost_snapshot::text AS "unitCostSnapshot"
  FROM inventory_transaction
  WHERE tx_type = 'count' AND reference_type = 'stock_count' AND reference_id = $1
  ORDER BY id ASC
  LIMIT ${STOCK_COUNT_MAX_LINES}`;

export const DB_NOW_SQL = `SELECT now() AS "now"`;
