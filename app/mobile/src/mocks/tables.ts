import type { TableList, TableSummary } from '@bar/contracts';

// Out of sortOrder on purpose: the seat sheet sorts by kind then sortOrder.
function seat(n: number, label: string, kind: TableSummary['kind'], seated: boolean): TableSummary {
  return {
    id: `e1000001-0000-4000-8000-00000000000${n}`,
    label,
    kind,
    sortOrder: n,
    currentVisit: seated
      ? {
          id: `aa000000-0000-4000-8000-00000000000${n}`,
          state: 'active',
          openedAt: '2026-12-11T13:30:00Z',
          guestLabel: null,
          total: '0.00',
          itemCount: 0,
          staffCalled: false,
          paymentPending: false,
        }
      : null,
    staffCall: null,
  };
}

export const mockTables: TableList = {
  items: [
    seat(5, 'T5', 'table', true),
    seat(2, 'C2', 'counter', true),
    seat(6, 'T6', 'table', false),
    seat(1, 'C1', 'counter', false),
    seat(3, 'T3', 'table', true),
  ],
};

let mockError = false;
let mockDelayMs = process.env.NODE_ENV === 'test' ? 0 : 300;

export function setMockTablesError(error: boolean): void {
  mockError = error;
}

export function setMockTablesDelayMs(ms: number): void {
  mockDelayMs = ms;
}

export async function fetchMockTables(): Promise<TableList> {
  if (mockDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, mockDelayMs));
  if (mockError) throw new Error('โหลดโต๊ะไม่สำเร็จ');
  return mockTables;
}
