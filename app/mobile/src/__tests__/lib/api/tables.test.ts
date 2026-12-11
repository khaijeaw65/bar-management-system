import { TableListSchema } from '@bar/contracts';
import { apiClient } from '../../../lib/api/client';
import { acknowledgeCall, getTables } from '../../../lib/api/tables';
import { getVisitTickets } from '../../../lib/api/tickets';
import { getFreshMockTables } from '../../../mocks/tables';
import { getFreshMockTickets } from '../../../mocks/tickets';

describe('tables API (real branch)', () => {
  const originalEnv = process.env.EXPO_PUBLIC_USE_MOCKS;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
  });

  afterEach(() => {
    process.env.EXPO_PUBLIC_USE_MOCKS = originalEnv;
    jest.restoreAllMocks();
  });

  it('getTables calls GET /tables and validates the list', async () => {
    const list = getFreshMockTables();
    const get = jest.spyOn(apiClient, 'get').mockResolvedValue(list);
    await expect(getTables()).resolves.toEqual(list);
    expect(get).toHaveBeenCalledWith('/tables');
  });

  it('getTables rejects a response that does not match TableListSchema', async () => {
    jest.spyOn(apiClient, 'get').mockResolvedValue({ items: [{ id: 'nope' }] });
    await expect(getTables()).rejects.toThrow();
  });

  it('acknowledgeCall posts to /tables/:seatId/acknowledge-call and returns { ok: true }', async () => {
    const post = jest.spyOn(apiClient, 'post').mockResolvedValue({ ok: true });
    const id = 'e0000001-0000-4000-8000-000000000007';
    await expect(acknowledgeCall(id)).resolves.toEqual({ ok: true });
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith(`/tables/${id}/acknowledge-call`);
  });

  it('getVisitTickets asks for the visit with waiting and served statuses', async () => {
    const list = getFreshMockTickets();
    const get = jest.spyOn(apiClient, 'get').mockResolvedValue(list);
    const visitId = 'd0000001-0000-4000-8000-000000000001';
    await expect(getVisitTickets(visitId)).resolves.toEqual(list);
    expect(get).toHaveBeenCalledWith('/tickets', {
      params: { visitId, status: 'pending,accepted,ready,issue,sent' },
    });
  });
});

describe('tables mock', () => {
  it('fixtures pass TableListSchema and cover table + counter, busy + free, bill + transfer calls', () => {
    const list = getFreshMockTables();
    expect(TableListSchema.safeParse(list).success).toBe(true);
    const kinds = new Set(list.items.map((s) => s.kind));
    expect(kinds).toEqual(new Set(['table', 'counter']));
    expect(list.items.some((s) => s.currentVisit === null)).toBe(true);
    expect(list.items.map((s) => s.staffCall?.reason).filter(Boolean)).toEqual(['bill', 'transfer']);
  });
});
