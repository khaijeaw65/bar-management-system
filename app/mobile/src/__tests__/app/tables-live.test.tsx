import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import type { MyPermissions, TableList } from '@bar/contracts';
import TabsLayout from '../../app/(tabs)/_layout';
import TablesScreen from '../../app/(tabs)/tables';
import { apiClient } from '../../lib/api/client';
import { clearTokens, saveTokens } from '../../lib/auth/token-storage';
import { resetAckedHere } from '../../lib/tables/acked-here';
import { getFreshMockTables } from '../../mocks/tables';
import type { FakeSocket } from '../../../test/fakeSocket';

interface ShownToast {
  label?: string;
  actionLabel?: string;
  onActionPress?: (helpers: { show: jest.Mock; hide: jest.Mock }) => void;
}

const mockShow = jest.fn<string, [ShownToast]>(() => 'toast-id');
const mockHide = jest.fn();
jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: mockShow, hide: mockHide }, isToastVisible: false }),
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
  return { Tabs, useLocalSearchParams: () => ({}), useRouter: () => ({ setParams: jest.fn() }) };
});

const perms: MyPermissions = { permissions: ['tables:read', 'orders:read'], groups: [] };
let tables: TableList;
let getSpy: jest.SpyInstance;

const tableCalls = () => getSpy.mock.calls.filter(([u]) => u === '/tables').length;
const socket = () => {
  const s = mockSockets[mockSockets.length - 1];
  if (!s) throw new Error('socket not created');
  return s;
};
const seatId = (label: string) => {
  const seat = tables.items.find((s) => s.label === label);
  if (!seat) throw new Error(`fixture ${label} missing`);
  return seat.id;
};
const wait = (ms: number) => act(async () => new Promise((r) => setTimeout(r, ms)));

async function renderApp() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } },
  });
  await render(
    <HeroUINativeProvider>
      <QueryClientProvider client={client}>
        <TabsLayout />
        <TablesScreen />
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
  await waitFor(() => expect(mockSockets).toHaveLength(1));
  await act(async () => socket().fire('connect'));
  await waitFor(() => expect(screen.getByTestId('seat-call-T2')).toBeTruthy());
  await waitFor(() => expect(mockShow).toHaveBeenCalled());
}

describe('Tables live updates (AC-4, AC-7)', () => {
  const originalEnv = process.env.EXPO_PUBLIC_USE_MOCKS;

  beforeEach(async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    mockSockets.length = 0;
    mockShow.mockClear();
    mockHide.mockClear();
    resetAckedHere();
    tables = getFreshMockTables();
    await saveTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' });
    getSpy = jest.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/tables') return tables;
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

  it('AC-4: cleared by another staff → the call Toast closes and "เอ รับเรียก T2 แล้ว" shows', async () => {
    await renderApp();
    mockShow.mockClear();
    const id = seatId('T2');
    await act(async () =>
      socket().fire('table.staff_call_cleared', {
        tableSeatId: id,
        acknowledgedBy: { staffId: '00000000-0000-4000-8000-000000000009', displayName: 'เอ' },
      }),
    );
    expect(mockHide).toHaveBeenCalledWith(`staff-call-${id}`);
    expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ label: 'เอ รับเรียก T2 แล้ว' }));
  });

  it('AC-4: cleared with acknowledgedBy null → closes silently', async () => {
    await renderApp();
    mockShow.mockClear();
    const id = seatId('T2');
    await act(async () => socket().fire('table.staff_call_cleared', { tableSeatId: id, acknowledgedBy: null }));
    expect(mockHide).toHaveBeenCalledWith(`staff-call-${id}`);
    expect(mockShow).not.toHaveBeenCalled();
  });

  it('AC-4: the echo of this phone\'s own รับทราบ closes silently', async () => {
    const post = jest.spyOn(apiClient, 'post').mockResolvedValue({ ok: true });
    await renderApp();
    const toast = mockShow.mock.calls.map(([t]) => t).find((t) => t.actionLabel === 'รับทราบ');
    await act(async () => toast?.onActionPress?.({ show: jest.fn(), hide: jest.fn() }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    mockShow.mockClear();
    await act(async () =>
      socket().fire('table.staff_call_cleared', {
        tableSeatId: seatId('T2'),
        acknowledgedBy: { staffId: '00000000-0000-4000-8000-000000000001', displayName: 'บีม' },
      }),
    );
    expect(mockShow).not.toHaveBeenCalled();
  });

  it.each([
    'visit.opened',
    'visit.state_changed',
    'table.staff_called',
    'table.staff_call_cleared',
    'order.created',
    'ticket.status_changed',
  ])('AC-7: %s refetches tables once', async (event) => {
    await renderApp();
    getSpy.mockImplementation(async (url: string) => {
      if (url === '/tables') return tables;
      if (url === '/me/permissions') return perms;
      return { items: [] }; // the queue refetch from order / ticket events
    });
    const before = tableCalls();
    await act(async () => socket().fire(event, {}));
    await wait(450);
    expect(tableCalls()).toBe(before + 1);
  });

  it('AC-7: a burst of events within 300 ms costs one refetch; a new call shows its Toast', async () => {
    await renderApp();
    const before = tableCalls();
    tables = {
      items: tables.items.map((s) =>
        s.label === 'T1' ? { ...s, staffCall: { reason: 'other', note: 'ขอน้ำแข็ง', calledAt: new Date().toISOString() } } : s,
      ),
    };
    await act(async () => {
      socket().fire('visit.state_changed', {});
      socket().fire('table.staff_called', {});
      socket().fire('visit.opened', {});
    });
    expect(tableCalls()).toBe(before);
    await wait(450);
    expect(tableCalls()).toBe(before + 1);
    await waitFor(() => expect(screen.getByTestId('seat-call-T1').props.children).toBe('เรียกพนักงาน · ขอน้ำแข็ง'));
    expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ label: 'T1 เรียกพนักงาน', actionLabel: 'รับทราบ' }));
  });

  it('AC-3: a seat cleared and calling again inside one refetch window gets a new Toast', async () => {
    await renderApp();
    mockShow.mockClear();
    const id = seatId('T2');
    tables = {
      items: tables.items.map((s) =>
        s.id === id ? { ...s, staffCall: { reason: 'other', note: null, calledAt: new Date().toISOString() } } : s,
      ),
    };
    await act(async () => {
      socket().fire('table.staff_call_cleared', { tableSeatId: id, acknowledgedBy: null });
      socket().fire('table.staff_called', {});
    });
    await wait(450);
    await waitFor(() =>
      expect(mockShow).toHaveBeenCalledWith(expect.objectContaining({ label: 'T2 เรียกพนักงาน', actionLabel: 'รับทราบ' })),
    );
  });

  it('a failed live refetch keeps the grid instead of the error screen', async () => {
    await renderApp();
    getSpy.mockImplementation(async (url: string) => {
      if (url === '/me/permissions') return perms;
      throw new Error('network');
    });
    await act(async () => socket().fire('visit.opened', {}));
    await wait(450);
    expect(screen.queryByText('โหลดโต๊ะไม่สำเร็จ')).toBeNull();
    expect(screen.getByTestId('seat-tile-T1')).toBeTruthy();
  });

  it('an open summary sheet refreshes on ticket.status_changed', async () => {
    let visitCalls = 0;
    getSpy.mockImplementation(async (url: string, config?: { params?: { visitId?: string } }) => {
      if (url === '/tables') return tables;
      if (url === '/me/permissions') return perms;
      if (url === '/tickets' && config?.params?.visitId) {
        visitCalls += 1;
        return { items: [] };
      }
      return { items: [] };
    });
    await renderApp();
    await act(async () => fireEvent.press(screen.getByTestId('seat-tile-T1')));
    await waitFor(() => expect(visitCalls).toBe(1));
    await act(async () => socket().fire('ticket.status_changed', {}));
    await waitFor(() => expect(visitCalls).toBe(2));
  });

  it('AC-7: reconnect refetches tables', async () => {
    await renderApp();
    await act(async () => socket().fire('disconnect', 'transport close'));
    const before = tableCalls();
    await act(async () => socket().fire('connect'));
    await wait(450);
    expect(tableCalls()).toBe(before + 1);
  });

  it('tables·7: the disconnected banner shows after > 3 s down', async () => {
    await renderApp();
    await act(async () => socket().fire('disconnect', 'transport close'));
    await waitFor(() => expect(screen.getByTestId('tables-disconnected')).toBeTruthy(), { timeout: 4500 });
    expect(screen.getByText('สถานะโต๊ะอาจไม่ล่าสุด กำลังเชื่อมต่อใหม่')).toBeTruthy();
  });
});
