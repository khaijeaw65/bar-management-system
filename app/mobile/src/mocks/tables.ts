import type { AcknowledgeCallResult, TableList, TableSummary, Ticket, TicketList } from '@bar/contracts';
import { ApiError } from '../lib/api/client';
import { minutesAgo, mockTicketsForSeat } from './tickets';

let mockError = false;
let mockDelayMs = process.env.NODE_ENV === 'test' ? 0 : 300;

export function setMockTablesError(error: boolean): void {
  mockError = error;
}

/** The seat-sheet tests (BRIEF-074) slow the fetch down to see the loading skeleton. */
export function setMockTablesDelayMs(ms: number): void {
  mockDelayMs = ms;
}

const seatId = (n: number) => `e0000001-0000-4000-8000-${String(n).padStart(12, '0')}`;
const visitId = (n: number) => `d0000001-0000-4000-8000-${String(n).padStart(12, '0')}`;

function seat(n: number, label: string, kind: TableSummary['kind'], sortOrder: number): TableSummary {
  return { id: seatId(n), label, kind, sortOrder, currentVisit: null, staffCall: null };
}

function busy(base: TableSummary, n: number, guestLabel: string | null, itemCount: number): TableSummary {
  return {
    ...base,
    currentVisit: {
      id: visitId(n),
      state: 'open',
      openedAt: minutesAgo(60),
      guestLabel,
      total: '640.00',
      itemCount,
      staffCalled: false,
      paymentPending: false,
    },
  };
}

/** Seat ids match the ticket fixtures (T1 = …001, C2 = …002, T3 = …003, C5 = …004, T4 = …005, C1 = …006, T2 = …007). */
export function getFreshMockTables(): TableList {
  const t2 = busy(seat(7, 'T2', 'table', 2), 7, 'มิน', 2);
  const t4 = busy(seat(5, 'T4', 'table', 4), 5, 'พีท', 2);
  return {
    items: [
      busy(seat(1, 'T1', 'table', 1), 1, 'ต้น', 3),
      { ...t2, staffCall: { reason: 'bill', note: null, calledAt: minutesAgo(1) } },
      busy(seat(3, 'T3', 'table', 3), 3, 'เจน', 4),
      { ...t4, staffCall: { reason: 'transfer', note: null, calledAt: minutesAgo(3) } },
      seat(8, 'T5', 'table', 5),
      busy(seat(6, 'C1', 'counter', 1), 6, 'กอล์ฟ', 1),
      busy(seat(2, 'C2', 'counter', 2), 2, null, 3),
      seat(9, 'C3', 'counter', 3),
      busy(seat(4, 'C5', 'counter', 5), 4, null, 4),
    ],
  };
}

/** Fresh fixture for read-only checks (BRIEF-074 seat sheet, schema test). */
export const mockTables: TableList = getFreshMockTables();

let mockState: TableList | null = null;

function current(): TableList {
  mockState ??= getFreshMockTables();
  return mockState;
}

export function resetMockTables(): void {
  mockState = null;
}

async function delay(): Promise<void> {
  if (mockDelayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, mockDelayMs));
  }
}

export async function fetchMockTables(): Promise<TableList> {
  await delay();
  if (mockError) {
    throw new Error('โหลดโต๊ะไม่สำเร็จ');
  }
  return current();
}

export async function acknowledgeMockCall(id: string): Promise<AcknowledgeCallResult> {
  await delay();
  const state = current();
  if (!state.items.some((s) => s.id === id)) {
    throw new ApiError(404, 'NOT_FOUND', 'ไม่พบโต๊ะ');
  }
  mockState = { items: state.items.map((s) => (s.id === id ? { ...s, staffCall: null } : s)) };
  return { ok: true };
}

/** T1 has one order already served, so the summary shows both sections in mock mode. */
function servedFixture(base: Ticket): Ticket {
  return {
    ...base,
    id: 'a0000001-0000-4000-8000-000000000039',
    orderId: '39393939-3939-4393-8393-393939393939',
    orderNumber: 39,
    status: 'sent',
    sentAt: minutesAgo(20),
    createdAt: minutesAgo(35),
    updatedAt: minutesAgo(20),
  };
}

export async function fetchMockVisitTickets(id: string): Promise<TicketList> {
  await delay();
  const owner = current().items.find((s) => s.currentVisit?.id === id);
  if (!owner) return { items: [] };
  const tickets = mockTicketsForSeat(owner.id);
  const [first] = tickets;
  const served = owner.label === 'T1' && first ? [servedFixture(first)] : [];
  return { items: [...tickets, ...served] };
}
