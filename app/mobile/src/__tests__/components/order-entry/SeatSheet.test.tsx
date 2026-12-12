import React from 'react';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import { SeatSheet } from '../../../components/order-entry/SeatSheet';
import { mockTables, setMockTablesDelayMs, setMockTablesError } from '../../../mocks/tables';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
}));

function seat(label: string) {
  const found = mockTables.items.find((entry) => entry.label === label);
  if (!found) throw new Error(`seat ${label} missing`);
  return found;
}

async function renderSheet() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return await render(
    <HeroUINativeProvider>
      <QueryClientProvider client={queryClient}>
        <SeatSheet isOpen onClose={jest.fn()} />
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
}

const tileIds = () => screen.getAllByTestId(/^seat-tile-/).map((node) => node.props.testID as string);

describe('SeatSheet (AC-2)', () => {
  beforeEach(() => {
    mockPush.mockClear();
    setMockTablesError(false);
    setMockTablesDelayMs(0);
  });

  afterEach(cleanup);

  it('groups seats เคาน์เตอร์ / โต๊ะ by sortOrder', async () => {
    await renderSheet();
    await screen.findByTestId('seat-tile-T3');
    expect(screen.getByText('สั่งให้โต๊ะไหน?')).toBeTruthy();
    expect(screen.getByText('เคาน์เตอร์')).toBeTruthy();
    expect(screen.getByText('โต๊ะ')).toBeTruthy();
    expect(tileIds()).toEqual([
      'seat-tile-C1',
      'seat-tile-C2',
      'seat-tile-C3',
      'seat-tile-C5',
      'seat-tile-T1',
      'seat-tile-T2',
      'seat-tile-T3',
      'seat-tile-T4',
      'seat-tile-T5',
    ]);
  });

  it('seated tile opens order/{currentVisit.id} with the seat label', async () => {
    await renderSheet();
    await fireEvent.press(await screen.findByTestId('seat-tile-T3'));
    const visitId = seat('T3').currentVisit?.id;
    expect(visitId).toBeDefined();
    expect(mockPush).toHaveBeenCalledWith(`/order/${visitId}?seat=T3`);
  });

  it('free tile shows "ให้ POS เปิด" and does nothing on tap', async () => {
    await renderSheet();
    const free = await screen.findByTestId('seat-tile-C3');
    expect(seat('C3').currentVisit).toBeNull();
    expect(within(free).getByText('ให้ POS เปิด')).toBeTruthy();
    expect(
      screen.getByText('บัญชีนี้สั่งได้เฉพาะโต๊ะที่เปิดแล้ว — โต๊ะว่างให้ POS หรือผู้จัดการเปิด'),
    ).toBeTruthy();
    await fireEvent.press(free);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('shows the loading skeleton first', async () => {
    setMockTablesDelayMs(80);
    await renderSheet();
    expect(screen.getByTestId('seat-sheet-loading')).toBeTruthy();
    expect(await screen.findByTestId('seat-tile-T3')).toBeTruthy();
    expect(screen.queryByTestId('seat-sheet-loading')).toBeNull();
  });

  it('error + "ลองอีกครั้ง" refetches', async () => {
    setMockTablesError(true);
    await renderSheet();
    expect(await screen.findByText('โหลดโต๊ะไม่สำเร็จ')).toBeTruthy();
    expect(screen.queryByTestId('seat-tile-T3')).toBeNull();

    setMockTablesError(false);
    await fireEvent.press(screen.getByText('ลองอีกครั้ง'));
    await waitFor(() => {
      expect(screen.getByTestId('seat-tile-T3')).toBeTruthy();
    });
  });
});
