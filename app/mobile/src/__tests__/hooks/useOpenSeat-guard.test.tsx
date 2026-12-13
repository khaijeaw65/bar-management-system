import React from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HeroUINativeProvider } from 'heroui-native';
import { useOpenSeat } from '../../hooks/useOpenSeat';
import { openVisit } from '../../lib/api/visits';
import { C3_SEAT_ID, openAnswer } from '../../../test/open-visit';

jest.mock('../../lib/api/visits', () => ({ openVisit: jest.fn() }));

function wrapper({ children }: Readonly<{ children: React.ReactNode }>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return (
    <HeroUINativeProvider>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </HeroUINativeProvider>
  );
}

describe('useOpenSeat — sheet close guard (device finding, audit round 1 run proof)', () => {
  afterEach(() => {
    cleanup();
    jest.useRealTimers();
  });

  it('ignores a sheet close request while the join dialog is up and briefly after it ends', async () => {
    jest.mocked(openVisit).mockResolvedValueOnce(openAnswer({ attached: true, guestLabel: 'เอ', openedByName: 'POS' }));
    const { result } = await renderHook(() => useOpenSeat(jest.fn()), { wrapper });
    expect(result.current.ignoreSheetClose()).toBe(false);

    await act(async () => {
      result.current.open({ id: C3_SEAT_ID, label: 'C3' });
    });
    await waitFor(() => expect(result.current.offer).not.toBeNull());
    expect(result.current.ignoreSheetClose()).toBe(true);

    jest.useFakeTimers({ now: Date.now(), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout'] });
    await act(async () => {
      result.current.chooseOther();
    });
    expect(result.current.offer).toBeNull();
    expect(result.current.ignoreSheetClose()).toBe(true);

    jest.setSystemTime(Date.now() + 1000);
    expect(result.current.ignoreSheetClose()).toBe(false);
  });
});
