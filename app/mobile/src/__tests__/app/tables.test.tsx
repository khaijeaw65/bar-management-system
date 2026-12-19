import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import TabsLayout from '../../app/(tabs)/_layout';
import TablesScreen from '../../app/(tabs)/tables';
import { apiClient } from '../../lib/api/client';
import { getFreshMockTables, resetMockTables, setMockTablesError } from '../../mocks/tables';
import { resetMockPermissions, setMockPermissions } from '../../mocks/permissions';
import { resetAckedHere } from '../../lib/tables/acked-here';

interface ShownToast {
  id?: string;
  variant?: string;
  label?: string;
  description?: string;
  actionLabel?: string;
  onActionPress?: (helpers: { show: jest.Mock; hide: jest.Mock }) => void;
}

const mockShow = jest.fn<string, [ShownToast]>(() => 'toast-id');
const mockHide = jest.fn();
jest.mock('heroui-native', () => ({
  ...jest.requireActual('heroui-native'),
  useToast: () => ({ toast: { show: mockShow, hide: mockHide }, isToastVisible: false }),
}));

jest.mock('lucide-react-native', () => ({ ClipboardList: () => null, LayoutGrid: () => null, Menu: () => null }));

/** Tabs stand-in: a screen is "in the bar" unless its `href` is null. */
jest.mock('expo-router', () => {
  const { Text: RNText } = jest.requireActual<typeof import('react-native')>('react-native');
  const Tabs = ({ children }: { children: React.ReactNode }) => children;
  Tabs.Screen = function TabScreen({ name, options }: { name: string; options?: { title?: string; href?: null } }) {
    return options?.href === null ? null : <RNText testID={`tab-${name}`}>{options?.title}</RNText>;
  };
  return { Tabs, useLocalSearchParams: () => ({}), useRouter: () => ({ setParams: jest.fn() }) };
});

function wrap(node: React.ReactNode) {
  // mutations gcTime 0: the acknowledge mutation's default 5-min GC timer would keep jest alive.
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } },
  });
  return (
    <HeroUINativeProvider>
      <QueryClientProvider client={client}>{node}</QueryClientProvider>
    </HeroUINativeProvider>
  );
}

const callToasts = () => mockShow.mock.calls.map(([t]) => t).filter((t) => t.actionLabel === 'รับทราบ');

describe('Tables tab (mocks mode)', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '1';
    mockShow.mockClear();
    mockHide.mockClear();
    resetMockTables();
    resetMockPermissions();
    resetAckedHere();
    setMockTablesError(false);
  });

  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
  });

  it('AC-1: the โต๊ะ tab shows with tables:read, between ออเดอร์ and อื่นๆ', async () => {
    await render(wrap(<TabsLayout />));
    await waitFor(() => expect(screen.getByTestId('tab-tables')).toBeTruthy());
    expect(screen.getAllByText(/ออเดอร์|โต๊ะ|อื่นๆ/).map((n) => n.props.children)).toEqual(['ออเดอร์', 'โต๊ะ', 'อื่นๆ']);
  });

  it('AC-1: without tables:read the tab is hidden and no call Toast appears', async () => {
    setMockPermissions(['orders:read', 'orders:update_status', 'venue:read']);
    await render(wrap(<TabsLayout />));
    await waitFor(() => expect(screen.getByTestId('tab-orders')).toBeTruthy());
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(screen.queryByTestId('tab-tables')).toBeNull();
    expect(callToasts()).toHaveLength(0);
  });

  it('AC-2: tiles in โต๊ะ then เคาน์เตอร์ by sortOrder, header counts busy / free', async () => {
    await render(wrap(<TablesScreen />));
    await waitFor(() => expect(screen.getByText('ใช้งาน 7 · ว่าง 2')).toBeTruthy());
    const order = screen.getAllByTestId(/^seat-tile-/).map((n) => n.props.testID.replace('seat-tile-', ''));
    expect(order).toEqual(['T1', 'T2', 'T3', 'T4', 'T5', 'C1', 'C2', 'C3', 'C5']);
    expect(screen.getByText('เคาน์เตอร์')).toBeTruthy();
    // busy tile: guest + item count; free tile: label only
    expect(screen.getByText('ต้น')).toBeTruthy();
    expect(screen.getAllByText('3 รายการ')).toHaveLength(2); // T1 and C2
    expect(screen.getByTestId('seat-tile-T5').props.accessibilityLabel).toBe('T5 ว่าง');
  });

  it('AC-2: loading skeleton, then the grid', async () => {
    await render(wrap(<TablesScreen />));
    expect(screen.getByTestId('tables-loading')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('tables-loading')).toBeNull());
  });

  it('AC-2: empty → "ยังไม่มีโต๊ะ"', async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    jest.spyOn(apiClient, 'get').mockResolvedValue({ items: [] });
    await render(wrap(<TablesScreen />));
    await waitFor(() => expect(screen.getByText('ยังไม่มีโต๊ะ')).toBeTruthy());
  });

  it('AC-2: error → Alert + ลองอีกครั้ง reloads', async () => {
    setMockTablesError(true);
    await render(wrap(<TablesScreen />));
    await waitFor(() => expect(screen.getByText('โหลดโต๊ะไม่สำเร็จ')).toBeTruthy());
    expect(screen.getByText('ตรวจการเชื่อมต่อแล้วลองอีกครั้ง')).toBeTruthy();
    setMockTablesError(false);
    fireEvent.press(screen.getByText('ลองอีกครั้ง'));
    await waitFor(() => expect(screen.getByText('ใช้งาน 7 · ว่าง 2')).toBeTruthy());
  });

  it('AC-3: a bill call shows the call skin + "เรียกเช็คบิล" and a sticky "T2 เรียกพนักงาน" Toast', async () => {
    await render(wrap(<><TabsLayout /><TablesScreen /></>));
    await waitFor(() => expect(screen.getByTestId('seat-call-T2')).toBeTruthy());
    expect(screen.getByTestId('seat-call-T2').props.children).toBe('เรียกเช็คบิล');
    expect(screen.getByTestId('seat-tile-T2').props.className).toContain('bg-accent-soft');
    await waitFor(() => expect(callToasts()).toHaveLength(1));
    expect(callToasts()[0]).toEqual(
      expect.objectContaining({ label: 'T2 เรียกพนักงาน', description: 'เรียกเช็คบิล', duration: 'persistent' }),
    );
  });

  it('AC-3: รับทราบ sends exactly one acknowledge, closes the Toast and the tile goes back to normal', async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    let tables = getFreshMockTables();
    jest.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/tables') return tables;
      if (url === '/me/permissions') return { permissions: ['tables:read', 'orders:read'], groups: [] };
      throw new Error(`unexpected GET ${url}`);
    });
    const post = jest.spyOn(apiClient, 'post').mockImplementation(async () => {
      tables = { items: tables.items.map((s) => (s.label === 'T2' ? { ...s, staffCall: null } : s)) };
      return { ok: true };
    });
    await render(wrap(<><TabsLayout /><TablesScreen /></>));
    await waitFor(() => expect(callToasts()).toHaveLength(1));
    const toast = callToasts()[0];
    const t2 = tables.items.find((s) => s.label === 'T2');

    await act(async () => {
      toast?.onActionPress?.({ show: jest.fn(), hide: jest.fn() });
      toast?.onActionPress?.({ show: jest.fn(), hide: jest.fn() });
    });

    await waitFor(() => expect(mockHide).toHaveBeenCalledWith(`staff-call-${t2?.id}`));
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith(`/tables/${t2?.id}/acknowledge-call`);
    await waitFor(() => expect(screen.queryByTestId('seat-call-T2')).toBeNull());
    expect(screen.getByTestId('seat-tile-T2').props.className).not.toContain('bg-accent-soft');
  });

  it('AC-3: a failed acknowledge shows the CD-08 danger Toast and keeps the call open', async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    const tables = getFreshMockTables();
    jest.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/tables') return tables;
      if (url === '/me/permissions') return { permissions: ['tables:read', 'orders:read'], groups: [] };
      throw new Error(`unexpected GET ${url}`);
    });
    jest.spyOn(apiClient, 'post').mockRejectedValue(new Error('Network Error'));
    await render(wrap(<><TabsLayout /><TablesScreen /></>));
    await waitFor(() => expect(callToasts()).toHaveLength(1));

    await act(async () => callToasts()[0]?.onActionPress?.({ show: jest.fn(), hide: jest.fn() }));

    await waitFor(() =>
      expect(mockShow).toHaveBeenCalledWith({
        variant: 'danger',
        label: 'บันทึกไม่สำเร็จ',
        description: 'สถานะยังไม่เปลี่ยน ตรวจการเชื่อมต่อแล้วกดอีกครั้ง',
      }),
    );
    expect(screen.getByTestId('seat-call-T2')).toBeTruthy();
  });

  it('AC-5: a transfer call shows "แจ้งโอนแล้ว" and has no รับทราบ action', async () => {
    await render(wrap(<><TabsLayout /><TablesScreen /></>));
    await waitFor(() => expect(screen.getByTestId('seat-call-T4')).toBeTruthy());
    expect(screen.getByTestId('seat-call-T4').props.children).toBe('แจ้งโอนแล้ว');
    await waitFor(() => expect(callToasts()).toHaveLength(1));
    expect(callToasts().some((t) => t.label?.startsWith('T4'))).toBe(false);
    expect(screen.queryByText('รับทราบ')).toBeNull();
  });

  it('AC-9: mock mode runs the tab — mock call, acknowledge, tile clears', async () => {
    await render(wrap(<><TabsLayout /><TablesScreen /></>));
    await waitFor(() => expect(callToasts()).toHaveLength(1));
    await act(async () => callToasts()[0]?.onActionPress?.({ show: jest.fn(), hide: jest.fn() }));
    await waitFor(() => expect(screen.queryByTestId('seat-call-T2')).toBeNull());
  });
});
