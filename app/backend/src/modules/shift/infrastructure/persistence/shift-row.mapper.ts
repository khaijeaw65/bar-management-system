import { money } from '../../../../common/money.js';
import {
  readDate,
  readOptionalDate,
  readOptionalText,
  readText,
} from '../../../../common/persistence/row-values.js';
import type { IShiftCheckRecord, IShiftRecord, IShiftTotals } from '../../domain/shift.types.js';

export function rowsOf(result: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(result)) return [];
  return result as Array<Record<string, unknown>>;
}

export function toShiftRecord(row: Record<string, unknown>): IShiftRecord {
  return {
    id: readText(row.id),
    businessDate: readText(row.business_date),
    windowStart: readDate(row.window_start),
    openedAt: readDate(row.opened_at),
    openedByName: readText(row.opened_by_name),
    closedAt: readOptionalDate(row.closed_at),
    closedByName: readOptionalText(row.closed_by_name),
    reviewedAt: readOptionalDate(row.reviewed_at),
    reviewedByName: readOptionalText(row.reviewed_by_name),
    note: readOptionalText(row.note),
    totals: toTotals(row),
  };
}

export function toCheckRecord(row: Record<string, unknown>): IShiftCheckRecord {
  return {
    id: readText(row.id),
    paymentId: readText(row.payment_id),
    checkedByName: readText(row.checked_by_name),
    checkedAt: readDate(row.checked_at),
    note: readOptionalText(row.note),
  };
}

/** The five snapshot columns are written together at close; any null means the shift is open. */
function toTotals(row: Record<string, unknown>): IShiftTotals | null {
  if (row.closed_at === null || row.closed_at === undefined) return null;
  return {
    transferVerified: money(readText(row.total_transfer_verified)),
    transferManual: money(readText(row.total_transfer_manual)),
    cash: money(readText(row.total_cash)),
    manualCount: Number(row.manual_count),
    manualUnchecked: Number(row.manual_unchecked),
  };
}
