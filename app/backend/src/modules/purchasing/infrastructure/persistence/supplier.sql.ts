import { QueryFailedError } from 'typeorm';

export const SUPPLIER_NAME_INDEX = 'uq_supplier_name_active';

export const SUPPLIER_LIST_LIMIT = 500;

export function isNameCollision(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driver = error.driverError as { code?: string; constraint?: string };
  return driver.code === '23505' && driver.constraint === SUPPLIER_NAME_INDEX;
}
