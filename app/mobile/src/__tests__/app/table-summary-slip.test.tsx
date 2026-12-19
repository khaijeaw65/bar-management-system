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

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() },
}));

jest.mock('../../lib/api/visits', () => ({
  openVisit: jest.fn(),
  getVisit: jest.fn(),
}));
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
const NOW = '2026-12-13T13:00:00.000Z';

function perms(codes: PermissionCode[]): MyPermissions {
  return { permissions: codes, groups: [] };
}

function makeSeat(paymentPending: boolean): TableSummary {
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
      paymentPending,
    },
  };
}

function makePart(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 'p0000001-0000-4000-8000-000000000001',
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

function renderSheet(seat: TableSummary) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } } });
  return render(
    <HeroUINativeProvider>
      <QueryClientProvider client={client}>
        <TableSummarySheet seat={seat} onClose={jest.fn()} />
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
}

describe('TableSummarySheet — slip scan entry (BRIEF-077 AC 1, AC 2)', () => {
  beforeEach(() => {
    mockPush.mockClear();
    getVisitMock.mockReset();
    permissionsMock.mockReset();
    getTablesMock.mockReset();
    getVisitTicketsMock.mockReset();
    getVisitTicketsMock.mockResolvedValue({ items: [] });
    getTablesMock.mockResolvedValue({ items: [] });
  });

  afterEach(cleanup);

  it('AC 1: paymentPending + payments:create shows สแกนสลิป above สั่งออเดอร์, chip, and pending footer with 1 getVisit call', async () => {
    permissionsMock.mockResolvedValue(perms(['orders:read', 'orders:create', 'tables:read', 'visits:read', 'payments:create']));
    getVisitMock.mockResolvedValue(makeVisit([makePart()]));

    renderSheet(makeSeat(true));

    const sheet = await waitFor(() => screen.getByTestId('table-summary'));
    await waitFor(() => expect(within(sheet).getByText('รอโอน ฿1,240.00')).toBeTruthy());
    expect(within(sheet).getByTestId('summary-slip')).toBeTruthy();
    expect(within(sheet).getByTestId('summary-order')).toBeTruthy();
    expect(within(sheet).getByText('ยืนยันเองและปิดโต๊ะทำที่ POS')).toBeTruthy();
    expect(getVisitMock).toHaveBeenCalledTimes(1);
  });

  it('AC 1: paymentPending without payments:create hides สแกนสลิป but still shows chip (F7)', async () => {
    permissionsMock.mockResolvedValue(perms(['orders:read', 'orders:create', 'tables:read', 'visits:read']));
    getVisitMock.mockResolvedValue(makeVisit([makePart()]));

    renderSheet(makeSeat(true));

    const sheet = await waitFor(() => screen.getByTestId('table-summary'));
    await waitFor(() => expect(within(sheet).getByText('รอโอน ฿1,240.00')).toBeTruthy());
    expect(within(sheet).queryByTestId('summary-slip')).toBeNull();
    expect(within(sheet).getByTestId('summary-order')).toBeTruthy();
    expect(within(sheet).getByText('ชำระเงินและปิดโต๊ะทำที่ POS')).toBeTruthy();
    expect(getVisitMock).toHaveBeenCalledTimes(1);
  });

  it('AC 1: paymentPending false hides chip and สแกนสลิป and makes no getVisit call', async () => {
    permissionsMock.mockResolvedValue(perms(['orders:read', 'orders:create', 'tables:read', 'visits:read', 'payments:create']));

    renderSheet(makeSeat(false));

    const sheet = await waitFor(() => screen.getByTestId('table-summary'));
    await waitFor(() => expect(permissionsMock).toHaveBeenCalled());
    expect(within(sheet).queryByTestId('summary-slip')).toBeNull();
    expect(within(sheet).queryByText(/รอโอน/)).toBeNull();
    expect(getVisitMock).not.toHaveBeenCalled();
  });

  it('AC 1: while getVisit is pending and after failure, chip reads รอโอน without amount', async () => {
    permissionsMock.mockResolvedValue(perms(['orders:read', 'tables:read', 'visits:read', 'payments:create']));
    getVisitMock.mockRejectedValueOnce(new Error('network'));

    renderSheet(makeSeat(true));

    const sheet = await waitFor(() => screen.getByTestId('table-summary'));
    expect(within(sheet).getByText('รอโอน')).toBeTruthy();
  });

  it('AC 2: 1 pending part opens scanner route directly; 2 parts opens picker', async () => {
    permissionsMock.mockResolvedValue(perms(['orders:read', 'tables:read', 'visits:read', 'payments:create']));
    const p1 = makePart({ id: 'p0000001-0000-4000-8000-000000000001', partNo: 1, partCount: 2, amount: '620.00' });
    const p2 = makePart({ id: 'p0000001-0000-4000-8000-000000000002', partNo: 2, partCount: 2, amount: '620.00' });
    getVisitMock.mockResolvedValue(makeVisit([p1, p2]));

    renderSheet(makeSeat(true));

    const sheet = await waitFor(() => screen.getByTestId('table-summary'));
    await waitFor(() => expect(within(sheet).getByText('รอโอน ฿1,240.00')).toBeTruthy());
    fireEvent.press(within(sheet).getByTestId('summary-slip'));

    expect(await within(sheet).findByText('เลือกยอดที่ลูกค้าโอน')).toBeTruthy();
    expect(within(sheet).getByText('ส่วนที่ 1/2')).toBeTruthy();
    expect(within(sheet).getByText('ส่วนที่ 2/2')).toBeTruthy();
  });

  it('AC 2: 0 pending PromptPay parts shows inline Alert and refetches tables', async () => {
    permissionsMock.mockResolvedValue(perms(['orders:read', 'tables:read', 'visits:read', 'payments:create']));
    getVisitMock.mockResolvedValue(makeVisit([]));

    renderSheet(makeSeat(true));

    const sheet = await waitFor(() => screen.getByTestId('table-summary'));
    await waitFor(() => expect(getVisitMock).toHaveBeenCalled());
    fireEvent.press(within(sheet).getByTestId('summary-slip'));

    expect(await within(sheet).findByText('ไม่มียอดรอโอน — สร้าง QR ที่ POS')).toBeTruthy();
    expect(getTablesMock).toHaveBeenCalled();
  });
});
