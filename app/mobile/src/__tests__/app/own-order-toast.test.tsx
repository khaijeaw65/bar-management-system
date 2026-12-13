import React from 'react';
import { act, render, screen, waitFor, cleanup } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import type { MyPermissions, Order, Ticket, TicketList, VenueSettings } from '@bar/contracts';
import TabsLayout from '../../app/(tabs)/_layout';
import OrdersScreen from '../../app/(tabs)/orders';
import { apiClient } from '../../lib/api/client';
import * as session from '../../lib/auth/session';
import * as newOrders from '../../lib/realtime/new-orders';
import { saveTokens, clearTokens } from '../../lib/auth/token-storage';
import { getFreshMockTickets } from '../../mocks/tickets';
import { getMockVenue } from '../../mocks/venue';
import { getMockPermissions } from '../../mocks/permissions';
import type { FakeSocket } from '../../../test/fakeSocket';
import { ME_STAFF_ID } from '../../../test/order-entry';

const mockShow = jest.fn();
jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: mockShow, hide: jest.fn() }, isToastVisible: false }),
}));

const mockSockets: FakeSocket[] = [];
jest.mock('socket.io-client', () => ({
  io: jest.fn((url: string, opts: { auth: Record<string, unknown> }) => {
    const { FakeSocket: Fake } = jest.requireActual<typeof import('../../../test/fakeSocket')>('../../../test/fakeSocket');
    const s = new Fake(url, opts);
    mockSockets.push(s);
    return s;
  }),
}));

jest.mock('lucide-react-native', () => ({ ClipboardList: () => null, Menu: () => null }));

jest.mock('expo-router', () => {
  const Tabs = ({ children }: { children: React.ReactNode }) => children;
  Tabs.Screen = function TabScreen() {
    return null;
  };
  return { Tabs, useRouter: () => ({ push: jest.fn(), back: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn() }) };
});

const fixtures = getFreshMockTickets().items;
const venue: VenueSettings = { ...getMockVenue(), kitchenDisplayEnabled: false };
const perms: MyPermissions = getMockPermissions();
const OTHER_STAFF_ID = 'c0000000-0000-4000-8000-0000000000a1';

const socket = () => {
  const s = mockSockets[mockSockets.length - 1];
  if (!s) throw new Error('socket not created');
  return s;
};

function newTicket(n: number): Ticket {
  const base = fixtures.find((t) => t.orderNumber === 43);
  if (!base) throw new Error('fixture missing');
  return {
    ...base,
    id: `a0000001-0000-4000-8000-00000000009${n}`,
    orderId: `99999999-9999-4999-8999-99999999999${n}`,
    orderNumber: 50 + n,
    seat: { ...base.seat, label: 'T3', kind: 'table' },
    createdAt: new Date().toISOString(),
  };
}

function orderPayload(ticket: Ticket, createdBy: Order['createdBy']): Order {
  return {
    id: ticket.orderId,
    visitId: 'aa000000-0000-4000-8000-000000000003',
    orderNumber: ticket.orderNumber,
    businessDate: '2026-12-13',
    createdAt: ticket.createdAt,
    createdBy,
    tickets: [ticket],
    total: '520.00',
  };
}

async function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(
    <HeroUINativeProvider>
      <QueryClientProvider client={client}>
        <TabsLayout />
        <OrdersScreen />
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
  await waitFor(() => expect(mockSockets).toHaveLength(1));
  await act(async () => socket().fire('connect'));
  await waitFor(() => expect(screen.getByText('#0043')).toBeTruthy());
}

describe('own order: no "ออเดอร์ใหม่" Toast (BRIEF-075 AC-1)', () => {
  const originalEnv = process.env.EXPO_PUBLIC_USE_MOCKS;

  beforeEach(async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    mockSockets.length = 0;
    mockShow.mockClear();
    await saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    jest.spyOn(session, 'getSession').mockReturnValue({ staffName: 'มิ้นท์', role: 'waiter', id: ME_STAFF_ID });
    jest.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      const queue: TicketList = { items: fixtures };
      if (url === '/tickets') return queue;
      if (url === '/venue') return venue;
      if (url === '/me/permissions') return perms;
      throw new Error(`unexpected GET ${url}`);
    });
  });

  afterEach(async () => {
    cleanup();
    await clearTokens();
    process.env.EXPO_PUBLIC_USE_MOCKS = originalEnv;
    jest.restoreAllMocks();
  });

  it.each([
    ['own id → no Toast', ME_STAFF_ID, 1, false],
    ['another id → Toast', OTHER_STAFF_ID, 2, true],
    ['no creator → Toast', null, 3, true],
  ])('%s; the card is highlighted either way', async (_name, staffId, n, toasts) => {
    const markSpy = jest.spyOn(newOrders, 'markNewOrder');
    await renderApp();
    const ticket = newTicket(n);
    const createdBy = staffId === null ? null : { staffId, displayName: 'พนักงาน' };
    await act(async () => socket().fire('order.created', orderPayload(ticket, createdBy)));

    await waitFor(() => expect(markSpy).toHaveBeenCalledWith([ticket.id]));
    const newOrderToasts = () =>
      mockShow.mock.calls.filter(([arg]) => (arg as { label?: string }).label === 'ออเดอร์ใหม่ T3');
    if (toasts) {
      await waitFor(() => expect(newOrderToasts()).toHaveLength(1));
    } else {
      expect(newOrderToasts()).toHaveLength(0);
    }
  });
});
