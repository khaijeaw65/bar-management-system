import { useQuery } from '@tanstack/react-query';
import { getDoorSummary } from '../lib/api/ticket-door';

export const doorSummaryKey = (eventId: string) => ['tickets', 'door-summary', eventId] as const;

/** "เข้างาน {checkedIn} / {sold}" for one event. */
export function useDoorSummary(eventId: string) {
  return useQuery({ queryKey: doorSummaryKey(eventId), queryFn: () => getDoorSummary(eventId) });
}
