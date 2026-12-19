import {
  PublicEventListSchema,
  TicketCheckInResultSchema,
  TicketDoorSummarySchema,
  type PublicEvent,
  type TicketCheckIn,
  type TicketCheckInResult,
  type TicketDoorSummary,
} from '@bar/contracts';
import { apiClient } from './client';
import { checkInMockTicket, fetchMockDoorEvents, fetchMockDoorSummary } from '../../mocks/ticket-door';

function mocksEnabled(): boolean {
  return process.env.EXPO_PUBLIC_USE_MOCKS === '1';
}

/** `GET /public/events` — the same list the web shows (P-4); the hook filters it. */
export async function getDoorEvents(): Promise<PublicEvent[]> {
  if (mocksEnabled()) return fetchMockDoorEvents();
  return PublicEventListSchema.parse(await apiClient.get('/public/events'));
}

/** `GET /tickets/door-summary` — sold and checked in for the counter. */
export async function getDoorSummary(eventId: string): Promise<TicketDoorSummary> {
  if (mocksEnabled()) return fetchMockDoorSummary(eventId);
  return TicketDoorSummarySchema.parse(await apiClient.get('/tickets/door-summary', { params: { eventId } }));
}

/** `POST /tickets/check-in` — 409 / 404 arrive as `ApiError` with `data` (used, wrong event). */
export async function checkInTicket(body: TicketCheckIn): Promise<TicketCheckInResult> {
  if (mocksEnabled()) return checkInMockTicket(body);
  return TicketCheckInResultSchema.parse(await apiClient.post('/tickets/check-in', body));
}
