import {
  TicketCheckInSchema,
  type PublicEvent,
  type TicketCheckIn,
  type TicketCheckInResult,
  type TicketDoorSummary,
} from '@bar/contracts';
import { ApiError } from '../lib/api/client';

export const VINYL_EVENT_ID = 'e1500000-0000-4000-8000-000000000002';
export const JAZZ_EVENT_ID = 'e1500000-0000-4000-8000-000000000004';

const CHECKED_IN_AT = '2026-12-12T13:14:00.000Z';
const BASE_CHECKED_IN = 72;

function event(id: string, title: string, startsAt: string, endsAt: string): PublicEvent {
  return {
    id,
    kind: 'ticketed',
    categoryName: null,
    title,
    posterUrl: null,
    description: null,
    startsAt,
    endsAt,
    performer: null,
    sale: null,
  };
}

export const MOCK_DOOR_EVENTS: PublicEvent[] = [
  event(VINYL_EVENT_ID, 'Vinyl Night vol.3', '2026-12-12T13:00:00.000Z', '2026-12-12T18:00:00.000Z'),
  event(JAZZ_EVENT_ID, 'Jazz & Gin', '2026-12-19T13:00:00.000Z', '2026-12-19T18:00:00.000Z'),
];

const SOLD: Record<string, number> = { [VINYL_EVENT_ID]: 80, [JAZZ_EVENT_ID]: 34 };
const CODES = ['A2B3C4', 'K7Q2MD'];

let events: PublicEvent[] | 'error' = MOCK_DOOR_EVENTS;
let failure: 'FORBIDDEN' | 'network' | null = null;
let used = new Set<string>();

export function setMockDoorEvents(next: PublicEvent[] | 'error'): void {
  events = next;
}

/** Check-in only: 403 or a network error. */
export function setMockDoorFailure(next: 'FORBIDDEN' | 'network' | null): void {
  failure = next;
}

export function resetMockDoor(): void {
  events = MOCK_DOOR_EVENTS;
  failure = null;
  used = new Set();
}

const delay = () => new Promise((resolve) => setTimeout(resolve, 300));

export async function fetchMockDoorEvents(): Promise<PublicEvent[]> {
  await delay();
  if (events === 'error') throw new ApiError(500, 'API_ERROR', 'Mock events error');
  return events;
}

/** No artificial delay: the counter hangs off the event list (300 ms) and must not double the wait; it renders nothing while loading. */
export async function fetchMockDoorSummary(eventId: string): Promise<TicketDoorSummary> {
  const base = eventId === VINYL_EVENT_ID ? BASE_CHECKED_IN : 0;
  return { sold: SOLD[eventId] ?? 0, checkedIn: base + used.size };
}

export async function checkInMockTicket(body: TicketCheckIn): Promise<TicketCheckInResult> {
  await delay();
  const { eventId, code } = TicketCheckInSchema.parse(body);
  if (failure === 'FORBIDDEN') throw new ApiError(403, 'FORBIDDEN', 'Mock forbidden');
  if (failure === 'network') throw new ApiError(0, 'NETWORK_ERROR', 'Mock network error');
  if (code === 'P4X9TA') {
    throw new ApiError(409, 'TICKET_WRONG_EVENT', 'Mock wrong event', {
      eventTitle: 'Vinyl Night vol.2',
      startsAt: '2026-11-14T13:00:00.000Z',
    });
  }
  const index = CODES.indexOf(code);
  if (eventId !== VINYL_EVENT_ID || index < 0) throw new ApiError(404, 'TICKET_NOT_FOUND', 'Mock not found');
  if (used.has(code)) {
    throw new ApiError(409, 'TICKET_USED', 'Mock used', { checkedInAt: CHECKED_IN_AT, checkedInByName: 'แนน' });
  }
  used.add(code);
  return {
    shortCode: code,
    buyerName: 'คุณบี',
    position: index + 1,
    holdQty: CODES.length,
    checkedInAt: CHECKED_IN_AT,
    otherUnused: CODES.filter((c) => c !== code && !used.has(c)),
  };
}
