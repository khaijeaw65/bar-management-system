import React from 'react';
import { act, render, screen, waitFor, cleanup } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import type { MenuAvailabilityChangedPayload, Ticket } from '@bar/contracts';
import TabsLayout from '../../app/(tabs)/_layout';
import OrdersScreen from '../../app/(tabs)/orders';
import { QUEUE_KEY } from '../../hooks/useTicketQueue';
import { saveTokens, clearTokens } from '../../lib/auth/token-storage';
import { getTicketDetailFixtures } from '../../mocks/tickets';
import type { FakeSocket } from '../../../test/fakeSocket';
import { fixture, getCalls, resetTransport, transport } from '../../../test/detailHarness';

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

jest.mock('lucide-react-native', () => ({ ClipboardList: () => null, LayoutGrid: () => null, Menu: () => null }));

jest.mock('expo-router', () => {
  const Tabs = ({ children }: { children: React.ReactNode }) => children;
  Tabs.Screen = function TabScreen() {
    return null;
  };
  // useRouter: OrdersScreen mounts the order FAB, whose seat sheet navigates (BRIEF-074).
  return { Tabs, router: { push: jest.fn(), back: jest.fn() }, useRouter: () => ({ push: jest.fn(), back: jest.fn() }) };
});

const socket = () => {
  const s = mockSockets[mockSockets.length - 1];
  if (!s) throw new Error('socket not created');
  return s;
};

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
  return client;
}

/** An escalated issue ticket and the same ticket after the POS fixed it (accepted, no cancel). */
function escalatedPair(base: Ticket): [Ticket, Ticket] {
  const { escalatedAt } = getTicketDetailFixtures();
  const issue = { reason: 'out_of_stock' as const, itemId: null, note: null, reportedBy: { staffId: '00000000-0000-4000-8000-000000000001', displayName: 'บีม' }, escalatedAt };
  return [{ ...base, status: 'issue', issue }, { ...base, status: 'accepted', issue: null }];
}

describe('BRIEF-060 §6 — useStaffRealtime notices (AC 8d, 8e)', () => {
  const originalEnv = process.env.EXPO_PUBLIC_USE_MOCKS;

  beforeEach(async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    mockSockets.length = 0;
    mockShow.mockClear();
    resetTransport();
    await saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' });
  });

  afterEach(async () => {
    cleanup();
    await clearTokens();
    process.env.EXPO_PUBLIC_USE_MOCKS = originalEnv;
    jest.restoreAllMocks();
  });

  it('8d: first load silent; ticket.status_changed refetch → one Toast; pull-to-refresh refetch → one more', async () => {
    const [issue48, fixed48] = escalatedPair(fixture(48));
    const [issue47, fixed47] = escalatedPair(fixture(47));
    transport.queue = { items: [issue47, issue48] };
    const client = await renderApp();
    await waitFor(() => expect(screen.getByText('#0048')).toBeTruthy());
    expect(mockShow).not.toHaveBeenCalled();

    transport.queue = { items: [issue47, fixed48] };
    await act(async () => socket().fire('ticket.status_changed', { ticketId: fixed48.id, status: 'accepted' }));
    await waitFor(() => expect(mockShow).toHaveBeenCalledTimes(1));
    expect(mockShow).toHaveBeenLastCalledWith({ variant: 'default', label: 'POS แก้ #0048 แล้ว' });

    // Pull-to-refresh is QueueList's RefreshControl → the queue query's refetch; no event involved.
    transport.queue = { items: [fixed47, fixed48] };
    await act(async () => {
      await client.refetchQueries({ queryKey: QUEUE_KEY });
    });
    await waitFor(() => expect(mockShow).toHaveBeenCalledTimes(2));
    expect(mockShow).toHaveBeenLastCalledWith({ variant: 'default', label: 'POS แก้ #0047 แล้ว' });
  });

  it('8e: menu.availability_changed with one autoVoided → queue refetched + one warning Toast with item, count, order and seat', async () => {
    transport.queue = { items: [fixture(43)] };
    await renderApp();
    await waitFor(() => expect(screen.getByText('#0043')).toBeTruthy());
    const queueGets = getCalls('/tickets');

    const payload: MenuAvailabilityChangedPayload = {
      menuItemId: 'c0000001-0000-4000-8000-000000000099',
      name: 'ยำหมูยอ',
      isAvailable: false,
      reason: null,
      autoVoided: [
        { ticketId: 'a0000001-0000-4000-8000-000000000049', orderNumber: 49, seatLabel: 'T6', itemCount: 1, ticketStatus: 'cancelled' },
      ],
      notVoided: [],
    };
    await act(async () => socket().fire('menu.availability_changed', payload));

    await waitFor(() => expect(getCalls('/tickets')).toBeGreaterThan(queueGets));
    expect(mockShow).toHaveBeenCalledTimes(1);
    expect(mockShow).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: 'warning',
        label: 'ยำหมูยอ หมด — ยกเลิกอัตโนมัติ 1 รายการ',
        description: '#0049 · แจ้งลูกค้าโต๊ะ T6',
      }),
    );
  });
});
