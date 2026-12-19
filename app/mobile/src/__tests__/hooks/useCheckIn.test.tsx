import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useCheckIn } from '../../hooks/useCheckIn';
import { useDoorSummary } from '../../hooks/useDoorSummary';
import * as meApi from '../../lib/api/me';
import { ApiError } from '../../lib/api/client';
import { VINYL_EVENT_ID, resetMockDoor, setMockDoorFailure } from '../../mocks/ticket-door';

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

describe('useCheckIn (BRIEF-148 P-6, P-7)', () => {
  beforeEach(() => resetMockDoor());
  afterEach(() => jest.restoreAllMocks());

  it('posts the code for the event, resolves the result and refreshes the counter', async () => {
    const { wrapper } = setup();
    const { result } = await renderHook(() => ({ in: useCheckIn(VINYL_EVENT_ID), sum: useDoorSummary(VINYL_EVENT_ID) }), { wrapper });
    await waitFor(() => expect(result.current.sum.data?.checkedIn).toBe(72));
    let answer: unknown;
    await act(async () => {
      answer = await result.current.in.mutateAsync('A2B3C4');
    });
    expect(answer).toMatchObject({ shortCode: 'A2B3C4', position: 1, holdQty: 2, otherUnused: ['K7Q2MD'] });
    await waitFor(() => expect(result.current.sum.data?.checkedIn).toBe(73));
  });

  it('a 409 rejects with the ApiError and its data', async () => {
    const { wrapper } = setup();
    const { result } = await renderHook(() => useCheckIn(VINYL_EVENT_ID), { wrapper });
    const error = await act(async () => result.current.mutateAsync('P4X9TA').catch((e: unknown) => e));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'TICKET_WRONG_EVENT' });
  });

  it('a 403 refetches the permissions', async () => {
    const permsSpy = jest.spyOn(meApi, 'getMyPermissions');
    setMockDoorFailure('FORBIDDEN');
    const { wrapper } = setup();
    const { result } = await renderHook(() => useCheckIn(VINYL_EVENT_ID), { wrapper });
    await act(async () => {
      await result.current.mutateAsync('A2B3C4').catch(() => undefined);
    });
    await waitFor(() => expect(permsSpy).toHaveBeenCalledTimes(1));
  });
});
