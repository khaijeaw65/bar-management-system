import React from 'react';
import { screen, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import type { MyPermissions, Ticket } from '@bar/contracts';
import OrdersScreen from '../../app/(tabs)/orders';
import { fixture, newClient, posts, renderWith, resetTransport, staffBeam, transport } from '../../../test/detailHarness';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() },
  useLocalSearchParams: () => ({}),
  // useRouter: OrdersScreen mounts the order FAB, whose seat sheet navigates (BRIEF-074).
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));

jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: jest.fn(), hide: jest.fn() }, isToastVisible: false }),
}));

const openParams = (t: Ticket) => ({ pathname: '/ticket/[ticketId]', params: { ticketId: t.id, orderId: t.orderId } });

describe('BRIEF-060 §6 — queue card tap (AC 1, AC 9)', () => {
  const originalEnv = process.env.EXPO_PUBLIC_USE_MOCKS;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    mockPush.mockClear();
    resetTransport();
  });

  afterEach(() => {
    cleanup();
    process.env.EXPO_PUBLIC_USE_MOCKS = originalEnv;
    jest.restoreAllMocks();
  });

  it('AC 1: pressing the #0043 card button sends one accept and does not open detail', async () => {
    const t43 = fixture(43);
    transport.queue = { items: [t43] };
    transport.onPost = async () => ({ ...t43, status: 'accepted', acceptedBy: staffBeam });
    await renderWith(<OrdersScreen />, newClient());
    fireEvent.press(await screen.findByTestId(`ticket-action-${t43.id}`));
    await waitFor(() => expect(posts().map((p) => p.url)).toEqual([`/tickets/${t43.id}/accept`]));
    expect(mockPush).not.toHaveBeenCalled();
  });

  const readOnly: MyPermissions['permissions'] = ['orders:read', 'venue:read'];
  it.each<[string, MyPermissions['permissions'] | null]>([
    ['with orders:update_status', null],
    ['read-only', readOnly],
  ])('AC 9 (%s): "ดูปัญหา" on #0048 opens detail; no ticket-action- button on it', async (_label, permissions) => {
    const t48 = fixture(48);
    transport.queue = { items: [t48] };
    if (permissions) transport.perms = { ...transport.perms, permissions };
    await renderWith(<OrdersScreen />, newClient());
    fireEvent.press(await screen.findByTestId(`ticket-issue-${t48.id}`));
    expect(mockPush).toHaveBeenCalledWith(openParams(t48));
    expect(screen.queryByTestId(`ticket-action-${t48.id}`)).toBeNull();
  });
});
