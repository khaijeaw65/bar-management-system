import { useQuery } from '@tanstack/react-query';
import { getDoorEvents } from '../lib/api/ticket-door';

export const DOOR_EVENTS_KEY = ['public', 'events'] as const;

/** P-4: ticketed events that have not ended, soonest first. Same cache key as the web's public list. */
export function useDoorEvents() {
  return useQuery({
    queryKey: DOOR_EVENTS_KEY,
    queryFn: getDoorEvents,
    select: (events) =>
      events
        .filter((e) => e.kind === 'ticketed' && new Date(e.endsAt).getTime() > Date.now())
        .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()),
  });
}
