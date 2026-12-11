import { QueryFailedError } from 'typeorm';

export const EVENT_CATEGORY_NAME_INDEX = 'uq_event_category_name_active';

export const EVENT_CATEGORY_LIST_LIMIT = 200;

export function isCategoryNameCollision(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driver = error.driverError as { code?: string; constraint?: string };
  return driver.code === '23505' && driver.constraint === EVENT_CATEGORY_NAME_INDEX;
}
