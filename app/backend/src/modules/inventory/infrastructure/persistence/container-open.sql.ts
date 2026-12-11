import { QueryFailedError } from 'typeorm';

// BRIEF-094 P-2: the interval is bounded by the two opens' own opened_at, read in SQL, so microseconds are kept.
export const SUM_INTERVAL_DELTA_SQL = `
  SELECT COALESCE(SUM(t.delta_quantity), 0)::text AS "total"
  FROM inventory_transaction t
  WHERE t.inventory_item_id = $1
    AND t.tx_type IN ('usage', 'cancel', 'waste')
    AND t.created_at > (SELECT opened_at FROM container_open WHERE id = $2)
    AND t.created_at <= (SELECT opened_at FROM container_open WHERE id = $3)`;

// BRIEF-096 P-8: net of the item's `count` rows in the same interval as SUM_INTERVAL_DELTA_SQL.
export const SUM_INTERVAL_COUNT_DELTA_SQL = `
  SELECT COALESCE(SUM(t.delta_quantity), 0)::text AS "total"
  FROM inventory_transaction t
  WHERE t.inventory_item_id = $1
    AND t.tx_type = 'count'
    AND t.created_at > (SELECT opened_at FROM container_open WHERE id = $2)
    AND t.created_at <= (SELECT opened_at FROM container_open WHERE id = $3)`;

// P-1 replay: the latest active open ordered before this one, by (opened_at, id).
export const FIND_ACTIVE_BEFORE_SQL = `
  SELECT o.id
  FROM container_open o
  WHERE o.inventory_item_id = $1
    AND o.undone_at IS NULL
    AND (o.opened_at, o.id) < (SELECT c.opened_at, c.id FROM container_open c WHERE c.id = $2)
  ORDER BY o.opened_at DESC, o.id DESC
  LIMIT 1`;

// P-4: clock_timestamp() is the wall clock after the locks, not the transaction start.
export const SECONDS_SINCE_OPENED_SQL = `
  SELECT EXTRACT(EPOCH FROM clock_timestamp() - opened_at)::float8 AS "seconds"
  FROM container_open WHERE id = $1`;

export const CLIENT_KEY_INDEX = 'container_open_client_key_key';

/** NEST-52: only a clash on the client-key index is a reused key; any other 23505 is rethrown. */
export function isClientKeyCollision(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driver = error.driverError as { code?: string; constraint?: string };
  return driver.code === '23505' && driver.constraint === CLIENT_KEY_INDEX;
}
