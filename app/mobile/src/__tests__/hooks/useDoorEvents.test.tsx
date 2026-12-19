import React from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useDoorEvents } from '../../hooks/useDoorEvents';
import { JAZZ_EVENT_ID, MOCK_DOOR_EVENTS, VINYL_EVENT_ID, resetMockDoor, setMockDoorEvents } from '../../mocks/ticket-door';

function wrapperWith(client: QueryClient) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

describe('useDoorEvents (BRIEF-148 P-4, P-8)', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-12T13:30:00Z'), doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'nextTick', 'setImmediate', 'queueMicrotask'] });
    resetMockDoor();
  });
  afterEach(() => jest.useRealTimers());

  it('keeps ticketed events that have not ended, soonest first, under the public events key', async () => {
    const [vinyl, jazz] = MOCK_DOOR_EVENTS;
    if (!vinyl || !jazz) throw new Error('fixtures missing');
    setMockDoorEvents([
      jazz,
      { ...vinyl, id: 'e1500000-0000-4000-8000-000000000009', title: 'ended', endsAt: '2026-12-12T13:00:00.000Z' },
      { ...vinyl, id: 'e1500000-0000-4000-8000-000000000008', title: 'free night', kind: 'open' },
      vinyl,
    ]);
    const client = newClient();
    const { result } = await renderHook(() => useDoorEvents(), { wrapper: wrapperWith(client) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.map((e) => e.id)).toEqual([VINYL_EVENT_ID, JAZZ_EVENT_ID]);
    expect(client.getQueryData(['public', 'events'])).toBeDefined();
  });

  it('reports an error from the list', async () => {
    setMockDoorEvents('error');
    const { result } = await renderHook(() => useDoorEvents(), { wrapper: wrapperWith(newClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
