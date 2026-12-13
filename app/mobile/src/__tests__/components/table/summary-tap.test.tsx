import React from 'react';
import { screen, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import type { TableSummary, Ticket } from '@bar/contracts';
import { TableSummarySheet } from '../../../components/table/TableSummarySheet';
import { getFreshMockTables } from '../../../mocks/tables';
import { FIXTURE_AT } from '../../../mocks/tickets';
import { fixture, newClient, renderWith, resetTransport, transport } from '../../../../test/detailHarness';

const calls: string[] = [];
const mockPush = jest.fn((..._args: unknown[]) => calls.push('push'));
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() },
}));

/** A busy seat relabelled T3 (the mock's T1 carries the open visit). */
function seatT3(): TableSummary {
  const seat = getFreshMockTables().items.find((s) => s.currentVisit !== null);
  if (!seat) throw new Error('fixture busy seat missing');
  return { ...seat, label: 'T3' };
}

const waiting = (): Ticket => fixture(44);
const served = (): Ticket => ({
  ...fixture(44),
  id: 'a0000001-0000-4000-8000-000000000091',
  orderNumber: 40,
  status: 'sent',
  sentAt: FIXTURE_AT,
});

describe('BRIEF-060 §6 — summary-sheet tap-through (AC 11, H8)', () => {
  const originalEnv = process.env.EXPO_PUBLIC_USE_MOCKS;
  const onClose = jest.fn(() => calls.push('close'));

  beforeEach(() => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    calls.length = 0;
    mockPush.mockClear();
    onClose.mockClear();
    resetTransport();
    transport.queue = { items: [waiting(), served()] };
  });

  afterEach(() => {
    cleanup();
    process.env.EXPO_PUBLIC_USE_MOCKS = originalEnv;
    jest.restoreAllMocks();
  });

  it.each([
    ['waiting', 'summary-waiting-44', waiting],
    ['served', 'summary-served-40', served],
  ])('tapping the %s row closes the sheet, then pushes detail for that ticket', async (_label, testID, make) => {
    const t = make();
    await renderWith(<TableSummarySheet seat={seatT3()} onClose={onClose} />, newClient());
    await waitFor(() => expect(screen.getByTestId(testID)).toBeTruthy());
    fireEvent.press(screen.getByTestId(testID));

    expect(calls).toEqual(['close', 'push']);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/ticket/[ticketId]', params: { ticketId: t.id, orderId: t.orderId } });
  });
});
