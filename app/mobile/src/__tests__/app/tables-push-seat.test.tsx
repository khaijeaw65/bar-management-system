import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import TablesScreen from '../../app/(tabs)/tables';
import { getFreshMockTables, resetMockTables } from '../../mocks/tables';
import { resetMockTickets } from '../../mocks/tickets';

let mockParams: { seatId?: string } = {};
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams, useRouter: () => ({ push: jest.fn() }) }));

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <HeroUINativeProvider>
      <QueryClientProvider client={client}>
        <TablesScreen />
      </QueryClientProvider>
    </HeroUINativeProvider>,
  );
}

beforeEach(() => {
  resetMockTables();
  resetMockTickets();
});
afterEach(() => {
  cleanup();
  mockParams = {};
});

describe('tables tab opened by a tapped push (AC-5)', () => {
  it('seatId opens that seat\'s sheet once; closing it does not reopen', async () => {
    const seat = getFreshMockTables().items.find((s) => s.label === 'T1');
    mockParams = { seatId: seat?.id };
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('table-summary')).toBeTruthy());
    fireEvent.press(screen.getByTestId('summary-scrim'));
    await waitFor(() => expect(screen.queryByTestId('table-summary')).toBeNull());
  });

  it('an unknown seatId opens nothing', async () => {
    mockParams = { seatId: '99999999-9999-4999-8999-999999999999' };
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('seat-tile-T1')).toBeTruthy());
    expect(screen.queryByTestId('table-summary')).toBeNull();
  });
});
