import {
  TicketListSchema,
  TicketSchema,
  type FlagIssueRequest,
  type ResolveIssueRequest,
  type Ticket,
  type TicketList,
} from '@bar/contracts';
import { apiClient } from './client';
import {
  fetchMockTickets,
  flagMockTicketIssue,
  resolveMockTicketIssue,
  transitionMockTicket,
} from '../../mocks/tickets';

export type TicketTransition = 'accept' | 'ready' | 'send';

/** Statuses the bar queue shows — `sent` and `cancelled` never appear (CD-08 §9). */
export const QUEUE_STATUSES = 'pending,accepted,ready,issue';

function mocksEnabled(): boolean {
  return process.env.EXPO_PUBLIC_USE_MOCKS === '1';
}

export async function getTicketQueue(): Promise<TicketList> {
  if (mocksEnabled()) {
    return fetchMockTickets();
  }
  const data = await apiClient.get('/tickets', { params: { status: QUEUE_STATUSES } });
  return TicketListSchema.parse(data);
}

export async function transitionTicket(id: string, action: TicketTransition): Promise<Ticket> {
  if (mocksEnabled()) {
    return transitionMockTicket(id, action);
  }
  const data = await apiClient.post(`/tickets/${id}/${action}`);
  return TicketSchema.parse(data);
}

/** `POST /tickets/:id/flag-issue` — pending / accepted / ready only (BRIEF-017). */
export async function flagTicketIssue(id: string, body: FlagIssueRequest): Promise<Ticket> {
  if (mocksEnabled()) {
    return flagMockTicketIssue(id, body);
  }
  const data = await apiClient.post(`/tickets/${id}/flag-issue`, body);
  return TicketSchema.parse(data);
}

/** `POST /tickets/:id/resolve` — substitute → accepted · escalate (once) → stays issue. */
export async function resolveTicketIssue(id: string, body: ResolveIssueRequest): Promise<Ticket> {
  if (mocksEnabled()) {
    return resolveMockTicketIssue(id, body);
  }
  const data = await apiClient.post(`/tickets/${id}/resolve`, body);
  return TicketSchema.parse(data);
}
