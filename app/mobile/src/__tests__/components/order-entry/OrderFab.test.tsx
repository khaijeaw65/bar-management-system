import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import { OrderFab } from '../../../components/order-entry/OrderFab';
import { setMockTablesDelayMs, setMockTablesError } from '../../../mocks/tables';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));

async function renderFab() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return await render(
    <HeroUINativeProvider>
      <QueryClientProvider client={queryClient}>
        <OrderFab />
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
}

describe('OrderFab (AC-1)', () => {
  beforeEach(() => {
    setMockTablesError(false);
    setMockTablesDelayMs(0);
  });

  afterEach(cleanup);

  it('shows "+ ออเดอร์" and opens the seat sheet', async () => {
    await renderFab();
    expect(screen.getByText('+ ออเดอร์')).toBeTruthy();
    expect(screen.queryByText('สั่งให้โต๊ะไหน?')).toBeNull();

    await fireEvent.press(screen.getByTestId('order-fab'));

    expect(await screen.findByText('สั่งให้โต๊ะไหน?')).toBeTruthy();
    expect(await screen.findByTestId('seat-tile-T3')).toBeTruthy();
  });
});
