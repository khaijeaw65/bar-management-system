import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import type { Ticket } from '@bar/contracts';
import TablesScreen from '../../app/(tabs)/tables';
import { apiClient } from '../../lib/api/client';
import { formatClock } from '../../lib/utils';
import { getFreshMockTables, resetMockTables } from '../../mocks/tables';
import { resetMockPermissions, setMockPermissions } from '../../mocks/permissions';
import { getFreshMockTickets, minutesAgo, resetMockTickets } from '../../mocks/tickets';

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } },
  });
  return render(
    <HeroUINativeProvider>
      <QueryClientProvider client={client}>
        <TablesScreen />
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
}

const t1 = () => {
  const seat = getFreshMockTables().items.find((s) => s.label === 'T1');
  if (!seat?.currentVisit) throw new Error('fixture T1 missing');
  return seat;
};

function served(base: Ticket, orderNumber: number, mins: number): Ticket {
  return { ...base, id: `a0000001-0000-4000-8000-0000000001${orderNumber}`, orderNumber, status: 'sent', sentAt: minutesAgo(mins) };
}

describe('Table summary sheet (AC-6)', () => {
  const originalEnv = process.env.EXPO_PUBLIC_USE_MOCKS;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '1';
    resetMockTables();
    resetMockTickets();
  });

  afterEach(() => {
    cleanup();
    process.env.EXPO_PUBLIC_USE_MOCKS = originalEnv;
    resetMockPermissions();
    jest.restoreAllMocks();
  });

  it('a busy tile opens ยังไม่เสิร์ฟ (status chip per ticket) and เสิร์ฟแล้ว "#n · เสิร์ฟ HH:MM น."', async () => {
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('seat-tile-T1')).toBeTruthy());
    fireEvent.press(screen.getByTestId('seat-tile-T1'));

    const sheet = await waitFor(() => screen.getByTestId('table-summary'));
    expect(within(sheet).getByText('โต๊ะ T1')).toBeTruthy();
    await waitFor(() => expect(within(sheet).getAllByTestId('summary-waiting-42')).toHaveLength(2));
    expect(within(sheet).getAllByText('ใหม่')).toHaveLength(2);
    const servedRow = within(sheet).getByTestId('summary-served-39');
    // the mock serves #0039 20 minutes ago
    expect(within(servedRow).getByText(`#0039 · เสิร์ฟ ${formatClock(minutesAgo(20))} น.`)).toBeTruthy();
    expect(within(sheet).getByText('ชำระเงินและปิดโต๊ะทำที่ POS')).toBeTruthy();
  });

  it('no close / pay / void / สั่งออเดอร์ control exists in the sheet', async () => {
    setMockPermissions(['orders:read', 'tables:read']); // no orders:create (BRIEF-076 D4)
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('seat-tile-T1')).toBeTruthy());
    fireEvent.press(screen.getByTestId('seat-tile-T1'));
    const sheet = await waitFor(() => screen.getByTestId('table-summary'));
    await waitFor(() => expect(within(sheet).getAllByTestId('summary-waiting-42')).toHaveLength(2));
    for (const label of ['ปิดโต๊ะ', 'ชำระเงิน', 'ยกเลิก', 'สั่งออเดอร์', 'void']) {
      expect(within(sheet).queryByText(label)).toBeNull();
    }
    expect(within(sheet).queryAllByRole('button')).toHaveLength(0);
  });

  it('nothing waiting → "ไม่มีออเดอร์ค้าง", served newest first', async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    const [base] = getFreshMockTickets().items;
    if (!base) throw new Error('fixture missing');
    const get = jest.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/tables') return getFreshMockTables();
      if (url === '/tickets') return { items: [served(base, 40, 50), served(base, 44, 5)] };
      throw new Error(`unexpected GET ${url}`);
    });
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('seat-tile-T1')).toBeTruthy());
    fireEvent.press(screen.getByTestId('seat-tile-T1'));

    await waitFor(() => expect(screen.getByText('ไม่มีออเดอร์ค้าง')).toBeTruthy());
    const rows = screen.getAllByTestId(/^summary-served-/).map((n) => n.props.testID);
    expect(rows).toEqual(['summary-served-44', 'summary-served-40']);
    expect(get).toHaveBeenCalledWith('/tickets', {
      params: { visitId: t1().currentVisit?.id, status: 'pending,accepted,ready,issue,sent' },
    });
  });

  it('load failure in the sheet → Alert + ลองอีกครั้ง', async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    let fail = true;
    jest.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/tables') return getFreshMockTables();
      if (url === '/tickets') {
        if (fail) throw new Error('network');
        return { items: [] };
      }
      throw new Error(`unexpected GET ${url}`);
    });
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('seat-tile-T1')).toBeTruthy());
    fireEvent.press(screen.getByTestId('seat-tile-T1'));
    await waitFor(() => expect(screen.getByText('โหลดออเดอร์ไม่สำเร็จ')).toBeTruthy());
    fail = false;
    fireEvent.press(screen.getByText('ลองอีกครั้ง'));
    await waitFor(() => expect(screen.getByText('ไม่มีออเดอร์ค้าง')).toBeTruthy());
  });

  it('a free tile does not open the sheet', async () => {
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('seat-tile-T5')).toBeTruthy());
    fireEvent.press(screen.getByTestId('seat-tile-T5'));
    expect(screen.queryByTestId('table-summary')).toBeNull();
  });
});
