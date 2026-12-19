import { PublicEventListSchema, TicketCheckInResultSchema, TicketDoorSummarySchema } from '@bar/contracts';
import { ApiError } from '../../lib/api/client';
import {
  JAZZ_EVENT_ID,
  MOCK_DOOR_EVENTS,
  VINYL_EVENT_ID,
  checkInMockTicket,
  fetchMockDoorEvents,
  fetchMockDoorSummary,
  resetMockDoor,
} from '../../mocks/ticket-door';

describe('ticket-door mocks (BRIEF-148 P-9)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetMockDoor();
  });
  afterEach(() => jest.useRealTimers());

  const run = async <T>(p: Promise<T>): Promise<T> => {
    await jest.advanceTimersByTimeAsync(400);
    return p;
  };

  it('fixtures pass the contract schemas', async () => {
    expect(() => PublicEventListSchema.parse(MOCK_DOOR_EVENTS)).not.toThrow();
    expect(await run(fetchMockDoorEvents())).toHaveLength(2);
    const summary = await run(fetchMockDoorSummary(VINYL_EVENT_ID));
    expect(TicketDoorSummarySchema.parse(summary)).toEqual({ sold: 80, checkedIn: 72 });
    expect(await run(fetchMockDoorSummary(JAZZ_EVENT_ID))).toEqual({ sold: 34, checkedIn: 0 });
  });

  it('a valid check-in answers the contract shape, counts, and the same code is then used', async () => {
    const first = await run(checkInMockTicket({ eventId: VINYL_EVENT_ID, code: 'A2B3C4' }));
    expect(TicketCheckInResultSchema.parse(first)).toMatchObject({ position: 1, holdQty: 2, otherUnused: ['K7Q2MD'] });
    expect((await run(fetchMockDoorSummary(VINYL_EVENT_ID))).checkedIn).toBe(73);
    const again = checkInMockTicket({ eventId: VINYL_EVENT_ID, code: 'A2B3C4' }).catch((e: unknown) => e);
    await jest.advanceTimersByTimeAsync(400);
    expect(await again).toMatchObject({ status: 409, code: 'TICKET_USED', data: { checkedInByName: 'แนน' } });
  });

  it('wrong-event and unknown codes answer 409 / 404', async () => {
    const wrong = checkInMockTicket({ eventId: VINYL_EVENT_ID, code: 'P4X9TA' }).catch((e: unknown) => e);
    const unknown = checkInMockTicket({ eventId: VINYL_EVENT_ID, code: 'K7Q2NX' }).catch((e: unknown) => e);
    await jest.advanceTimersByTimeAsync(400);
    expect(await wrong).toBeInstanceOf(ApiError);
    expect(await wrong).toMatchObject({ status: 409, code: 'TICKET_WRONG_EVENT', data: { eventTitle: 'Vinyl Night vol.2' } });
    expect(await unknown).toMatchObject({ status: 404, code: 'TICKET_NOT_FOUND' });
  });
});
