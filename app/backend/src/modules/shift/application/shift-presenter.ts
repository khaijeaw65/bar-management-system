import type { Shift } from '@bar/contracts';
import type { IShiftRecord } from '../domain/shift.types.js';

export function toShift(record: IShiftRecord): Shift {
  return {
    id: record.id,
    businessDate: record.businessDate,
    windowStart: record.windowStart.toISOString(),
    openedAt: record.openedAt.toISOString(),
    openedByName: record.openedByName,
    closedAt: record.closedAt?.toISOString() ?? null,
    closedByName: record.closedByName,
    reviewedAt: record.reviewedAt?.toISOString() ?? null,
    reviewedByName: record.reviewedByName,
    note: record.note,
    status: record.closedAt === null ? 'open' : 'closed',
  };
}
