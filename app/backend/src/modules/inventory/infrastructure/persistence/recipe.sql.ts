import { QueryFailedError } from 'typeorm';

// P-4 step 1: one advisory lock per variant (pattern: the order business-date lock).
export const LOCK_RECIPE_SQL = `SELECT pg_advisory_xact_lock(hashtextextended('recipe:' || $1, 0))`;

// Postgres default name for the unnamed FK in StockCore (menu_variant_ingredient.menu_item_variant_id).
export const VARIANT_FK = 'menu_variant_ingredient_menu_item_variant_id_fkey';

export function isUnknownVariant(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driver = error.driverError as { code?: string; constraint?: string };
  return driver.code === '23503' && driver.constraint === VARIANT_FK;
}

// BRIEF-099 P-2: 20 variants × 50 lines is the most one menu item can hold (contract caps).
export const MAX_RECIPE_DETAIL_ROWS = 1000;

/** Reads menu_variant_ingredient only, never other menu tables (NEST-94 exception, BRIEF-085 P-14). */
export const FIND_RECIPE_DETAILS_SQL = `
  SELECT
    mvi.menu_item_variant_id AS "variantId",
    i.id AS "inventoryItemId",
    i.name AS "name",
    i.category AS "category",
    i.unit AS "unit",
    i.container_name AS "containerName",
    i.container_size::text AS "containerSize",
    mvi.quantity_used::text AS "quantity",
    i.is_active AS "isActive"
  FROM menu_variant_ingredient mvi
  JOIN inventory_item i ON i.id = mvi.inventory_item_id
  WHERE mvi.menu_item_variant_id = ANY($1::uuid[])
  ORDER BY i.name ASC, i.id ASC
  LIMIT ${MAX_RECIPE_DETAIL_ROWS}
`;
