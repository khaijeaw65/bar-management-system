import type { StockCountDraft, StockCountResult, StockCountVariance } from '@bar/contracts';
import { countDifference, differenceValue, sumMoney } from '../domain/count-math.js';
import type { ICountLedgerRow, IDraftLine, IStockCount, IVarianceLine } from '../domain/stock-count.types.js';

// BRIEF-096 response shapes (P-1, P-4, P-5), built from domain rows. Function-only file (NEST-18).

/** P-1: blind — the draft never carries a system quantity. */
export function toDraftResponse(count: IStockCount, lines: readonly IDraftLine[], countedByName: string | null): StockCountDraft {
  return {
    id: count.id,
    status: 'draft',
    countedBy: { staffId: count.countedBy, displayName: countedByName },
    lines: lines.map((line) => ({
      inventoryItemId: line.inventoryItemId,
      name: line.name,
      unit: line.unit,
      countedQty: line.countedQty,
    })),
  };
}

/** P-4: difference = counted − frozen system; value at the live average cost; total = Σ rounded values. */
export function toVarianceResponse(count: IStockCount, lines: readonly IVarianceLine[]): StockCountVariance {
  const rows = lines.map((line) => {
    const difference = countDifference(line.countedQty, line.systemQty);
    return {
      inventoryItemId: line.inventoryItemId,
      name: line.name,
      unit: line.unit,
      countedQty: line.countedQty,
      systemQty: line.systemQty,
      difference,
      differenceValue: differenceValue(difference, line.averageCost),
    };
  });
  return {
    id: count.id,
    status: 'submitted',
    submittedAt: requireTime(count.submittedAt, count.id).toISOString(),
    lines: rows,
    totalDifferenceValue: sumMoney(rows.map((row) => row.differenceValue)),
  };
}

/** P-5: from the count's own ledger rows and their cost snapshots, so every replay answers the same. */
export function toResultResponse(count: IStockCount, rows: readonly ICountLedgerRow[]): StockCountResult {
  return {
    id: count.id,
    status: 'confirmed',
    confirmedAt: requireTime(count.confirmedAt, count.id).toISOString(),
    applied: rows.length,
    totalDifferenceValue: sumMoney(rows.map((row) => differenceValue(row.deltaQuantity, row.unitCostSnapshot))),
  };
}

function requireTime(value: Date | null, countId: string): Date {
  if (value === null) throw new Error(`stock_count ${countId} is missing its status time`);
  return value;
}
