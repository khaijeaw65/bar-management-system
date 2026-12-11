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
