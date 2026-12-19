import React, { act } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import TablesScreen from '../../app/(tabs)/tables';
import { getFreshMockTables, resetMockTables } from '../../mocks/tables';
import { resetMockTickets } from '../../mocks/tickets';

// A tiny reactive stand-in for the route params: a tapped push navigates with { seatId }, and
// setParams({ seatId: undefined }) removes it — like expo-router, where a change re-renders the screen.
type Params = { seatId?: string };
let mockParams: Params = {};
const mockListeners = new Set<() => void>();
function setMockParams(next: Params) {
  mockParams = next;
  mockListeners.forEach((l) => l());
}
const mockSetParams = jest.fn((next: Params) => setMockParams({ ...mockParams, ...next, seatId: next.seatId }));
jest.mock('expo-router', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
  return {
    useLocalSearchParams: () =>
      useSyncExternalStore(
        (l: () => void) => {
          mockListeners.add(l);
          return () => mockListeners.delete(l);
        },
        () => mockParams,
      ),
    useRouter: () => ({ push: jest.fn(), setParams: mockSetParams }),
  };
});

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

const seatIdOf = (label: string) => getFreshMockTables().items.find((s) => s.label === label)?.id;

beforeEach(() => {
  resetMockTables();
  resetMockTickets();
});
afterEach(() => {
  cleanup();
  mockParams = {};
  mockSetParams.mockClear();
});

describe('tables tab opened by a tapped push (AC-5)', () => {
  it('seatId opens that seat\'s sheet; closing it does not reopen', async () => {
    mockParams = { seatId: seatIdOf('T1') };
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('table-summary')).toBeTruthy());
    fireEvent.press(screen.getByTestId('summary-scrim'));
    await waitFor(() => expect(screen.queryByTestId('table-summary')).toBeNull());
  });

  it('a second push for the same seat opens the sheet again after it was closed', async () => {
    const seatId = seatIdOf('T1');
    mockParams = { seatId };
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('table-summary')).toBeTruthy());
    fireEvent.press(screen.getByTestId('summary-scrim'));
    await waitFor(() => expect(screen.queryByTestId('table-summary')).toBeNull());
    expect(mockSetParams).toHaveBeenCalledWith({ seatId: undefined });

    act(() => setMockParams({ seatId })); // the next tap navigates with the same seat
    await waitFor(() => expect(screen.getByTestId('table-summary')).toBeTruthy());
  });

  it('an unknown seatId opens nothing', async () => {
    mockParams = { seatId: '99999999-9999-4999-8999-999999999999' };
    await renderScreen();
    await waitFor(() => expect(screen.getByTestId('seat-tile-T1')).toBeTruthy());
    expect(screen.queryByTestId('table-summary')).toBeNull();
  });
});
