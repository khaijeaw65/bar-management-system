import React from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useDoorSummary } from '../../hooks/useDoorSummary';
import { JAZZ_EVENT_ID, VINYL_EVENT_ID, resetMockDoor } from '../../mocks/ticket-door';

describe('useDoorSummary (BRIEF-148 P-8)', () => {
  beforeEach(() => resetMockDoor());

  it('reads sold and checked-in for the event under the door-summary key', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const vinyl = await renderHook(() => useDoorSummary(VINYL_EVENT_ID), { wrapper });
    const jazz = await renderHook(() => useDoorSummary(JAZZ_EVENT_ID), { wrapper });
    await waitFor(() => expect(vinyl.result.current.data).toEqual({ sold: 80, checkedIn: 72 }));
    await waitFor(() => expect(jazz.result.current.data).toEqual({ sold: 34, checkedIn: 0 }));
    expect(client.getQueryData(['tickets', 'door-summary', VINYL_EVENT_ID])).toEqual({ sold: 80, checkedIn: 72 });
  });
});
