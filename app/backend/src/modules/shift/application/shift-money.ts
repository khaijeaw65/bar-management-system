import type { HandConfirmedItem, PaymentCheck, PaymentConfirmedVia, ShiftSummary } from '@bar/contracts';
import { fromSatang, toSatang } from '../../../common/money.js';
import type { IPaidPaymentRecord } from '../../payment/domain/payment.types.js';
import type { IShiftCheckRecord, IShiftTotals } from '../domain/shift.types.js';

// P-3 money rule: buckets by confirmed_via, never by method (a promptpay bill paid in cash is cash).
type Bucket = 'transferVerified' | 'transferManual' | 'cash';

const BUCKET_BY_VIA: ReadonlyMap<PaymentConfirmedVia, Bucket> = new Map([
  ['slip_verify', 'transferVerified'],
  ['webhook', 'transferVerified'],
  ['manual', 'transferManual'],
  ['cash', 'cash'],
]);

function bucketOf(row: IPaidPaymentRecord): Bucket | undefined {
  return row.confirmedVia === null ? undefined : BUCKET_BY_VIA.get(row.confirmedVia);
}

export function completedRows(rows: readonly IPaidPaymentRecord[]): IPaidPaymentRecord[] {
  return rows.filter((row) => row.status === 'completed');
}

export function manualRows(rows: readonly IPaidPaymentRecord[]): IPaidPaymentRecord[] {
  return rows.filter((row) => row.confirmedVia === 'manual');
}

/** Completed rows no bucket takes: no current writer makes one, so each is logged. */
export function unclassifiedRows(completed: readonly IPaidPaymentRecord[]): IPaidPaymentRecord[] {
  return completed.filter((row) => bucketOf(row) === undefined);
}

export function totalsOf(completed: readonly IPaidPaymentRecord[], checks: readonly IShiftCheckRecord[]): IShiftTotals {
  const satang: Record<Bucket, number> = { transferVerified: 0, transferManual: 0, cash: 0 };
  for (const row of completed) {
    const bucket = bucketOf(row);
    if (bucket) satang[bucket] += toSatang(row.amount);
  }
  const ticked = new Set(checks.map((check) => check.paymentId));
  const manual = manualRows(completed);
  return {
    transferVerified: fromSatang(satang.transferVerified),
    transferManual: fromSatang(satang.transferManual),
    cash: fromSatang(satang.cash),
    manualCount: manual.length,
    manualUnchecked: manual.filter((row) => !ticked.has(row.id)).length,
  };
}

export function summaryOf(totals: IShiftTotals): ShiftSummary {
  const total = toSatang(totals.transferVerified) + toSatang(totals.transferManual) + toSatang(totals.cash);
  return {
    transferVerified: totals.transferVerified,
    transferManual: totals.transferManual,
    cash: totals.cash,
    total: fromSatang(total),
    manualCount: totals.manualCount,
    manualUnchecked: totals.manualUnchecked,
  };
}

export function handConfirmedItems(
  manual: readonly IPaidPaymentRecord[],
  checks: readonly IShiftCheckRecord[],
): HandConfirmedItem[] {
  const byPayment = new Map(checks.map((check) => [check.paymentId, check]));
  return manual.map((row) => handConfirmedItem(row, byPayment.get(row.id) ?? null));
}

export function handConfirmedItem(row: IPaidPaymentRecord, check: IShiftCheckRecord | null): HandConfirmedItem {
  return {
    paymentId: row.id,
    tableLabel: row.seatLabel,
    amount: row.amount,
    confirmedByName: row.confirmedByName,
    confirmedAt: row.paidAt.toISOString(),
    reason: row.statusReason,
    note: row.statusNote,
    checked: check ? toPaymentCheck(check) : null,
  };
}

function toPaymentCheck(check: IShiftCheckRecord): PaymentCheck {
  return { byName: check.checkedByName, at: check.checkedAt.toISOString(), note: check.note };
}
