import { useQuery } from '@tanstack/react-query';
import { getTables } from '../lib/api/tables';
import { getVisitTickets } from '../lib/api/tickets';

export const TABLES_KEY = ['tables', 'list'] as const;

export const VISIT_TICKETS_PREFIX = ['tickets', 'visit'] as const;

function visitTicketsKey(visitId: string) {
  return [...VISIT_TICKETS_PREFIX, visitId] as const;
}

/** `GET /tables`; off without `tables:read` so the call is never made. */
export function useTables(enabled: boolean) {
  return useQuery({ queryKey: TABLES_KEY, queryFn: getTables, enabled });
}

/** The visit's waiting + served tickets for the summary sheet (tables·3). */
export function useVisitTickets(visitId: string) {
  return useQuery({ queryKey: visitTicketsKey(visitId), queryFn: () => getVisitTickets(visitId) });
}
