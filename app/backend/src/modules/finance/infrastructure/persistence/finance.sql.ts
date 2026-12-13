import { readDate, readOptionalText, readText } from '../../../../common/persistence/row-values.js';
import type { IManualExpenseRow, IRecurringExpense } from '../../domain/finance.types.js';

/** Upper bound on every finance list read (NEST-44); a month or a category is tens of rows. */
export const FINANCE_LIST_LIMIT = 500;

const MANUAL_SELECT = `
  SELECT e.id, e.category_id, c.name AS category_name, (c.deleted_at IS NOT NULL) AS category_deleted,
         e.amount::text AS amount, e.incurred_on::text AS incurred_on, e.note, e.created_at
    FROM expense e
    JOIN expense_category c ON c.id = e.category_id
   WHERE e.source = 'manual' AND e.deleted_at IS NULL`;

const MANUAL_ORDER = `ORDER BY e.incurred_on DESC, e.created_at DESC, e.id DESC LIMIT ${FINANCE_LIST_LIMIT}`;

export const MANUAL_IN_MONTH_SQL = `${MANUAL_SELECT} AND e.incurred_on BETWEEN $1 AND $2 ${MANUAL_ORDER}`;

export const MANUAL_OF_CATEGORY_SQL = `${MANUAL_SELECT} AND e.category_id = $1 ${MANUAL_ORDER}`;

export const MANUAL_BY_ID_SQL = `${MANUAL_SELECT} AND e.id = $1`;

const TEMPLATE_SELECT = `
  SELECT r.id, r.category_id, c.name AS category_name, (c.deleted_at IS NOT NULL) AS category_deleted, r.name,
         r.amount::text AS amount, r.active_from::text AS active_from, r.active_until::text AS active_until,
         r.created_at
    FROM recurring_expense r
    JOIN expense_category c ON c.id = r.category_id`;

export const TEMPLATES_STARTED_BY_SQL = `${TEMPLATE_SELECT}
   WHERE r.active_from <= $1
   ORDER BY r.created_at DESC, r.id DESC LIMIT ${FINANCE_LIST_LIMIT}`;

export const TEMPLATES_LIVE_SQL = `${TEMPLATE_SELECT}
   WHERE c.deleted_at IS NULL
     AND ($1::uuid IS NULL OR r.category_id = $1::uuid)
     AND (NOT $2::boolean OR r.active_until IS NULL)
   ORDER BY r.active_from DESC, r.name, r.id LIMIT ${FINANCE_LIST_LIMIT}`;

export const TEMPLATE_BY_ID_SQL = `${TEMPLATE_SELECT} WHERE r.id = $1`;

export const TEMPLATE_LOCK_BY_ID_SQL = `${TEMPLATE_BY_ID_SQL} FOR UPDATE OF r`;

export function toManualRow(row: Record<string, unknown>): IManualExpenseRow {
  return {
    id: readText(row.id),
    categoryId: readText(row.category_id),
    categoryName: readText(row.category_name),
    categoryDeleted: readFlag(row.category_deleted),
    amount: readText(row.amount),
    incurredOn: readText(row.incurred_on),
    note: readOptionalText(row.note),
    createdAt: readDate(row.created_at),
  };
}

export function toRecurring(row: Record<string, unknown>): IRecurringExpense {
  return {
    id: readText(row.id),
    categoryId: readText(row.category_id),
    categoryName: readText(row.category_name),
    categoryDeleted: readFlag(row.category_deleted),
    name: readText(row.name),
    amount: readText(row.amount),
    activeFrom: readText(row.active_from),
    activeUntil: readOptionalText(row.active_until),
    createdAt: readDate(row.created_at),
  };
}

function readFlag(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new Error('row is missing a boolean');
  return value;
}
