import { ApiError, apiClient } from '../../../lib/api/client';
import { openVisit } from '../../../lib/api/visits';
import { getFreshMockTables, resetMockTables, setMockOpenVisitForbidden, fetchMockTables } from '../../../mocks/tables';
import { openAnswer } from '../../../../test/open-visit';

const seatId = (label: string) => {
  const found = getFreshMockTables().items.find((entry) => entry.label === label);
  if (!found) throw new Error(`seat ${label} missing`);
  return found.id;
};

describe('openVisit', () => {
  const originalEnv = process.env.EXPO_PUBLIC_USE_MOCKS;
  afterEach(() => {
    process.env.EXPO_PUBLIC_USE_MOCKS = originalEnv;
    jest.restoreAllMocks();
    setMockOpenVisitForbidden(false);
    resetMockTables();
  });

  it('real branch: POSTs /visits and validates the body', async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    const post = jest.spyOn(apiClient, 'post').mockResolvedValue(openAnswer({ attached: false }));
    const result = await openVisit({ tableSeatId: seatId('C3'), via: 'app' });
    expect(post).toHaveBeenCalledWith('/visits', { tableSeatId: seatId('C3'), via: 'app' });
    expect(result.attached).toBe(false);
  });

  it('mock: a free seat opens once, the second open attaches to the same visit', async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '1';
    const first = await openVisit({ tableSeatId: seatId('C3'), via: 'app' });
    const second = await openVisit({ tableSeatId: seatId('C3'), via: 'app' });
    expect(first.attached).toBe(false);
    expect(second.attached).toBe(true);
    expect(second.visit.id).toBe(first.visit.id);
    const c3 = (await fetchMockTables()).items.find((entry) => entry.label === 'C3');
    expect(c3?.currentVisit?.id).toBe(first.visit.id);
  });

  it('mock: 403 when forced, 404 for an unknown seat', async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '1';
    await expect(openVisit({ tableSeatId: '00000000-0000-4000-8000-000000000000', via: 'app' })).rejects.toMatchObject({ status: 404 });
    setMockOpenVisitForbidden(true);
    await expect(openVisit({ tableSeatId: seatId('C3'), via: 'app' })).rejects.toBeInstanceOf(ApiError);
  });
});
