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
