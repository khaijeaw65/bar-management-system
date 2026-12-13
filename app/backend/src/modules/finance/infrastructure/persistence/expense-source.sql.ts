// Expenses finance does not write (BRIEF-149 P-1, P-6): receipt expense lines, performer fees of published events,
// and payroll rows. Other modules' tables are read by SQL only, as pnl.sql.ts: finance imports no other module.
import { readDate, readOptionalText, readText } from '../../../../common/persistence/row-values.js';
import type { ISourcedExpenseRow } from '../../domain/finance.types.js';
import { CUTOFF_CTE, businessDayOf, inBusinessDays } from './business-day.sql.js';
import { FINANCE_LIST_LIMIT, readFlag } from './finance.sql.js';

/** The system categories receipt lines and performer fees are filed under (P-2, P-6). */
export const RECEIPT_CATEGORY_NAME = 'วัตถุดิบไม่นับสต็อก';
export const PERFORMER_CATEGORY_NAME = 'ค่านักดนตรี (อีเวนต์)';

export const SYSTEM_CATEGORIES_SQL = `SELECT id, name FROM expense_category WHERE is_system AND name = ANY($1::text[])`;

// Paid or not does not matter (accrual); a cancelled receipt counts nowhere.
const RECEIPT_ROWS = `
  SELECT l.id AS source_ref, l.line_total AS amount, ${businessDayOf('r.received_at')} AS incurred_on,
         l.description AS label, r.created_at, l.line_no
    FROM stock_receipt_line l
    JOIN stock_receipt r ON r.id = l.receipt_id
    CROSS JOIN rules
   WHERE l.is_expense AND r.cancelled_at IS NULL AND ${inBusinessDays('r.received_at')}`;

// Read live while published (P-1): a cancelled or draft event, or one without a fee, costs nothing.
const EVENT_ROWS = `
  SELECT e.id AS source_ref, e.performer_fee AS amount, ${businessDayOf('e.starts_at')} AS incurred_on,
         e.title AS label, e.created_at, 0 AS line_no
    FROM event e
    CROSS JOIN rules
   WHERE e.status = 'published' AND e.performer_fee IS NOT NULL AND ${inBusinessDays('e.starts_at')}`;

/** One source's rows between business days $1 and $2, filed under category $3. */
function sourceList(source: 'receipt' | 'event', rows: string): string {
  return `
  WITH ${CUTOFF_CTE}, src AS (${rows})
  SELECT '${source}' AS source, src.source_ref, c.id AS category_id, c.name AS category_name,
         (c.deleted_at IS NOT NULL) AS category_deleted, src.amount::text AS amount,
         src.incurred_on::text AS incurred_on, src.label, src.created_at, src.line_no
    FROM src
    JOIN expense_category c ON c.id = $3
   ORDER BY src.incurred_on DESC, src.created_at DESC, src.line_no, src.source_ref
   LIMIT ${FINANCE_LIST_LIMIT}`;
}

// One row per month and category, so no LIMIT: a capped list would understate the P&L (BRIEF-131 P-7).
function sourceTotals(rows: string): string {
  return `
  WITH ${CUTOFF_CTE}, src AS (${rows})
  SELECT to_char(src.incurred_on, 'YYYY-MM') AS month, c.id AS category_id, c.name AS category_name,
         (c.deleted_at IS NOT NULL) AS category_deleted, SUM(src.amount)::text AS amount
    FROM src
    JOIN expense_category c ON c.id = $3
   GROUP BY 1, c.id
   ORDER BY 1`;
}

export const RECEIPT_LIST_SQL = sourceList('receipt', RECEIPT_ROWS);
export const RECEIPT_TOTALS_SQL = sourceTotals(RECEIPT_ROWS);
export const EVENT_LIST_SQL = sourceList('event', EVENT_ROWS);
export const EVENT_TOTALS_SQL = sourceTotals(EVENT_ROWS);

// Payroll writes its own dated rows (staff-schedule Q1): incurred_on is already a business date.
export const PAYROLL_LIST_SQL = `
  SELECT 'payroll' AS source, x.id AS source_ref, c.id AS category_id, c.name AS category_name,
         (c.deleted_at IS NOT NULL) AS category_deleted, x.amount::text AS amount,
         x.incurred_on::text AS incurred_on, x.note AS label, x.created_at, 0 AS line_no
    FROM expense x
    JOIN expense_category c ON c.id = x.category_id
   WHERE x.source = 'payroll' AND x.deleted_at IS NULL AND x.incurred_on BETWEEN $1 AND $2
   ORDER BY x.incurred_on DESC, x.created_at DESC, x.id DESC
   LIMIT ${FINANCE_LIST_LIMIT}`;

export const PAYROLL_TOTALS_SQL = `
  SELECT to_char(x.incurred_on, 'YYYY-MM') AS month, c.id AS category_id, c.name AS category_name,
         (c.deleted_at IS NOT NULL) AS category_deleted, SUM(x.amount)::text AS amount
    FROM expense x
    JOIN expense_category c ON c.id = x.category_id
   WHERE x.source = 'payroll' AND x.deleted_at IS NULL AND x.incurred_on BETWEEN $1 AND $2
   GROUP BY 1, c.id
   ORDER BY 1, c.id`;

export function toSourcedRow(row: Record<string, unknown>): ISourcedExpenseRow {
  return {
    source: readSource(row.source),
    sourceRef: readText(row.source_ref),
    categoryId: readText(row.category_id),
    categoryName: readText(row.category_name),
    categoryDeleted: readFlag(row.category_deleted),
    amount: readText(row.amount),
    incurredOn: readText(row.incurred_on),
    label: readOptionalText(row.label),
    createdAt: readDate(row.created_at),
    lineNo: readInt(row.line_no),
  };
}

function readSource(value: unknown): ISourcedExpenseRow['source'] {
  if (value === 'receipt' || value === 'event' || value === 'payroll') return value;
  throw new Error('row has an unknown expense source');
}

function readInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) throw new Error('row is missing an integer');
  return value;
}
