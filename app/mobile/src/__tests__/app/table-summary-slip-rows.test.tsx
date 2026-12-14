import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import type { MyPermissions, Payment, PermissionCode, TableSummary, VisitDetail } from '@bar/contracts';
import { TableSummarySheet } from '../../components/table/TableSummarySheet';
import { getVisit } from '../../lib/api/visits';
import { getMyPermissions } from '../../lib/api/me';
import { getTables } from '../../lib/api/tables';
import { getVisitTickets } from '../../lib/api/tickets';

// Brief §6 rows 1 and 2 not covered by the locked table-summary-slip.test.tsx (audit round 1, #2, #6, #7, #10).
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() },
}));
jest.mock('../../lib/api/visits', () => ({ openVisit: jest.fn(), getVisit: jest.fn() }));
jest.mock('../../lib/api/me', () => ({ getMyPermissions: jest.fn() }));
jest.mock('../../lib/api/tables', () => ({ getTables: jest.fn() }));
jest.mock('../../lib/api/tickets', () => ({ getVisitTickets: jest.fn() }));

const getVisitMock = jest.mocked(getVisit);
const permissionsMock = jest.mocked(getMyPermissions);
const getTablesMock = jest.mocked(getTables);
const getVisitTicketsMock = jest.mocked(getVisitTickets);

const VISIT_ID = 'd0000001-0000-4000-8000-000000000003';
const SEAT_ID = 'e0000001-0000-4000-8000-000000000003';
const ATTEMPT_ID = 'f0000001-0000-4000-8000-000000000001';
const PART_1 = 'c1000001-0000-4000-8000-000000000001';
const PART_2 = 'c1000001-0000-4000-8000-000000000002';
const NOW = '2026-12-13T13:00:00.000Z';
const ALL = ['orders:read', 'orders:create', 'tables:read', 'visits:read', 'payments:create'] as PermissionCode[];

function perms(codes: PermissionCode[]): MyPermissions {
  return { permissions: codes, groups: [] };
}

function makeSeat(): TableSummary {
  return {
    id: SEAT_ID,
    label: 'T3',
    kind: 'table',
    sortOrder: 3,
    staffCall: null,
    currentVisit: {
      id: VISIT_ID,
      state: 'open',
      openedAt: NOW,
      guestLabel: 'คุณเอ',
      total: '1240.00',
      itemCount: 3,
      staffCalled: false,
      paymentPending: true,
    },
  };
}

function makePart(overrides: Partial<Payment> = {}): Payment {
  return {
    id: PART_1,
    attemptId: ATTEMPT_ID,
    visitId: VISIT_ID,
    partNo: 1,
    partCount: 1,
    amount: '1240.00',
    method: 'promptpay',
    status: 'pending',
    confirmedVia: null,
    slipTransRef: null,
    slipAmount: null,
    statusReason: null,
    statusNote: null,
    qrPayload: '000201010211',
    expiresAt: null,
    paidAt: null,
    createdBy: null,
    updatedBy: null,
    createdAt: NOW,
    ...overrides,
  };
}

function makeVisit(parts: Payment[]): VisitDetail {
  return {
    id: VISIT_ID,
    tableSeatId: SEAT_ID,
    seatLabel: 'T3',
    seatKind: 'table',
    state: 'open',
    openedAt: NOW,
    closedAt: null,
    guestLabel: 'คุณเอ',
    openedBy: null,
    openedVia: 'pos',
    orders: [],
    bill: { total: '1240.00', paid: '0.00', remaining: '1240.00', locked: true },
    payments: parts.length > 0 ? [{ attemptId: ATTEMPT_ID, visitId: VISIT_ID, mode: 'merge', total: '1240.00', parts }] : [],
    deposit: null,
  };
}

async function renderSheet() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } } });
  await render(
    <HeroUINativeProvider>
      <QueryClientProvider client={client}>
        <TableSummarySheet seat={makeSeat()} onClose={jest.fn()} />
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
  return waitFor(() => screen.getByTestId('table-summary'));
}

describe('TableSummarySheet — slip rows beyond the lock (BRIEF-077 §6 rows 1, 2)', () => {
  beforeEach(() => {
    mockPush.mockClear();
    getVisitMock.mockReset();
    permissionsMock.mockReset();
    permissionsMock.mockResolvedValue(perms(ALL));
    getTablesMock.mockReset();
    getTablesMock.mockResolvedValue({ items: [] });
    getVisitTicketsMock.mockReset();
    getVisitTicketsMock.mockResolvedValue({ items: [] });
  });

  afterEach(cleanup);

  it('AC 1: สแกนสลิป sits directly above สั่งออเดอร์ in the bottom group; the chip is in the header row', async () => {
    getVisitMock.mockResolvedValue(makeVisit([makePart()]));
    const sheet = await renderSheet();
    await waitFor(() => expect(within(sheet).getByText('รอโอน ฿1,240.00')).toBeTruthy());

    const actions = within(sheet).getByTestId('summary-actions');
    const ids = within(actions).getAllByRole('button').map((button) => button.props.testID);
    expect(ids).toEqual(['summary-slip', 'summary-order']);
    expect(within(actions).queryByTestId('summary-payment-chip')).toBeNull();
  });

  it('AC 1: after getVisit fails the chip still reads รอโอน without an amount', async () => {
    getVisitMock.mockRejectedValue(new Error('network'));
    const sheet = await renderSheet();

    await waitFor(() => expect(getVisitMock).toHaveBeenCalled());
    await waitFor(() => expect(within(sheet).queryByTestId('summary-slip-spinner')).toBeNull());
    expect(within(sheet).getByText('รอโอน')).toBeTruthy();
    expect(within(sheet).queryByText(/รอโอน ฿/)).toBeNull();
  });

  it('U1 (audit #6): สแกนสลิป shows its spinner while the visit loads, and not after', async () => {
    let resolveVisit: (visit: VisitDetail) => void = () => undefined;
    getVisitMock.mockReturnValue(new Promise<VisitDetail>((resolve) => { resolveVisit = resolve; }));
    const sheet = await renderSheet();

    await waitFor(() => expect(within(sheet).getByTestId('summary-slip-spinner')).toBeTruthy());
    resolveVisit(makeVisit([makePart()]));
    await waitFor(() => expect(within(sheet).queryByTestId('summary-slip-spinner')).toBeNull());
  });

  it('U1 (audit #7): no chip when the loaded visit has 0 offered parts', async () => {
    let resolveVisit: (visit: VisitDetail) => void = () => undefined;
    getVisitMock.mockReturnValue(new Promise<VisitDetail>((resolve) => { resolveVisit = resolve; }));
    const sheet = await renderSheet();

    // held open, so the loading chip is seen before the visit resolves however fast the host runs
    await waitFor(() => expect(within(sheet).getByText('รอโอน')).toBeTruthy());
    resolveVisit(makeVisit([]));
    await waitFor(() => expect(within(sheet).queryByTestId('summary-payment-chip')).toBeNull());
    expect(within(sheet).queryByText(/รอโอน/)).toBeNull();
  });

  it('AC 2: one offered part pushes the scanner route with its ids, no picker', async () => {
    getVisitMock.mockResolvedValue(makeVisit([makePart()]));
    const sheet = await renderSheet();
    await waitFor(() => expect(within(sheet).getByText('รอโอน ฿1,240.00')).toBeTruthy());

    fireEvent.press(within(sheet).getByTestId('summary-slip'));

    await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(1));
    expect(mockPush).toHaveBeenCalledWith(`/slip/${PART_1}?visitId=${VISIT_ID}&seat=T3&guest=${encodeURIComponent('คุณเอ')}`);
    expect(within(sheet).queryByText('เลือกยอดที่ลูกค้าโอน')).toBeNull();
  });

  it('AC 2: a held deposit part is not offered — chip shows the rest, the scanner opens directly, no ส่วนที่', async () => {
    const held = makePart({ id: PART_1, partNo: 1, partCount: 2, amount: '500.00', qrPayload: null });
    const rest = makePart({ id: PART_2, partNo: 2, partCount: 2, amount: '740.00' });
    getVisitMock.mockResolvedValue(makeVisit([held, rest]));
    const sheet = await renderSheet();
    await waitFor(() => expect(within(sheet).getByText('รอโอน ฿740.00')).toBeTruthy());

    fireEvent.press(within(sheet).getByTestId('summary-slip'));

    await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(1));
    expect(mockPush.mock.calls[0]?.[0]).toContain(`/slip/${PART_2}?`);
    expect(within(sheet).queryByText(/ส่วนที่/)).toBeNull();
  });
});
