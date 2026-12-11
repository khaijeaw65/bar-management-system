import { QueryFailedError } from 'typeorm';

export const NAME_INDEX = 'uq_inventory_item_name_active';

export const LIST_LIMIT = 500;

// Same rule as stockStatusOf: 'low' or 'out' — category C never has a status (P-7).
export const LOW_OR_OUT = `item.category <> 'C' AND (item.quantityOnHand <= 0 OR (item.lowStockThreshold IS NOT NULL AND item.quantityOnHand <= item.lowStockThreshold))`;

/** DR-025: the unique index is the referee; only a clash on that index is a name clash. */
export function isNameCollision(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driver = error.driverError as { code?: string; constraint?: string };
  return driver.code === '23505' && driver.constraint === NAME_INDEX;
}

/** A case-insensitive substring pattern; `%`, `_` and `\` in the text match themselves. */
export function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}

/**
 * P-3: per listed item, the latest open that was not undone and what has been used since it — usage, cancel and
 * waste rows after opened_at (BRIEF-094 P-2 window, open-ended), floored at 0. Category C or no container → no row.
 */
export const SINCE_OPEN_SQL = `
  WITH latest AS (
    SELECT DISTINCT ON (o.inventory_item_id) o.inventory_item_id, o.opened_at, o.container_size_snapshot
    FROM container_open o
    WHERE o.inventory_item_id = ANY($1::uuid[]) AND o.undone_at IS NULL
    ORDER BY o.inventory_item_id, o.opened_at DESC, o.id DESC
  )
  SELECT l.inventory_item_id AS "itemId",
         GREATEST(0, -COALESCE(SUM(t.delta_quantity), 0))::numeric(12,3)::text AS used,
         l.container_size_snapshot::numeric(12,3)::text AS size
  FROM latest l
  JOIN inventory_item i ON i.id = l.inventory_item_id AND i.category <> 'C' AND i.container_size IS NOT NULL
  LEFT JOIN inventory_transaction t
    ON t.inventory_item_id = l.inventory_item_id
   AND t.tx_type IN ('usage', 'cancel', 'waste')
   AND t.created_at > l.opened_at
  GROUP BY l.inventory_item_id, l.container_size_snapshot
  LIMIT ${LIST_LIMIT}`;
