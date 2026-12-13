import React from 'react';
import { screen, fireEvent, waitFor, cleanup } from '@testing-library/react-native';
import type { MyPermissions } from '@bar/contracts';
import OrdersScreen from '../../../app/(tabs)/orders';
import { fixture, newClient, posts, renderWith, resetTransport, staffBeam, transport } from '../../../../test/detailHarness';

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

const a11y = (actionName: string) => ({ nativeEvent: { actionName } });

// Audit round 2 #3 — CD-08 §9: the card is one screen-reader element; its status step is a card action.
describe('BRIEF-060 — queue card accessibility (CD-08 §9)', () => {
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

  it('labels the card with its summary and offers "รับออเดอร์" as an action that sends one accept', async () => {
    const t43 = fixture(43);
    transport.queue = { items: [t43] };
    transport.onPost = async () => ({ ...t43, status: 'accepted', acceptedBy: staffBeam });
    await renderWith(<OrdersScreen />, newClient());
    const card = await screen.findByTestId(`order-card-press-${t43.id}`);

    const lines = t43.items.map((l) => `${l.quantity}× ${l.name}`).join(', ');
    expect(card.props.accessibilityLabel).toBe(`#${String(t43.orderNumber).padStart(4, '0')} · ${t43.seat.label} · ใหม่ · ${lines}`);
    expect(card.props.accessibilityActions).toEqual([{ name: 'activate' }, { name: 'status', label: 'รับออเดอร์' }]);

    fireEvent(card, 'accessibilityAction', a11y('status'));
    await waitFor(() => expect(posts().map((p) => p.url)).toEqual([`/tickets/${t43.id}/accept`]));
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('activate opens detail; a read-only account gets no status action', async () => {
    const t43 = fixture(43);
    transport.queue = { items: [t43] };
    const readOnly: MyPermissions['permissions'] = ['orders:read', 'venue:read'];
    transport.perms = { ...transport.perms, permissions: readOnly };
    await renderWith(<OrdersScreen />, newClient());
    const card = await screen.findByTestId(`order-card-press-${t43.id}`);

    expect(card.props.accessibilityActions).toEqual([{ name: 'activate' }]);
    fireEvent(card, 'accessibilityAction', a11y('activate'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/ticket/[ticketId]', params: { ticketId: t43.id, orderId: t43.orderId } });
    expect(posts()).toEqual([]);
  });
});
