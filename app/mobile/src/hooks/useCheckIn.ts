import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { TicketCheckInResult, TicketDoorSummary } from '@bar/contracts';
import { ApiError } from '../lib/api/client';
import { getMyPermissions } from '../lib/api/me';
import { checkInTicket } from '../lib/api/ticket-door';
import { doorSummaryKey } from './useDoorSummary';
import { PERMISSIONS_KEY } from './useMyPermissions';

/**
 * `POST /tickets/check-in` for one event; the variable is the 6-letter code. A 200 moves the counter at once and
 * refetches it; a 403 reads `/me/permissions` once more (P-7, same idea as usePlaceOrder).
 */
export function useCheckIn(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation<TicketCheckInResult, Error, string>({
    mutationFn: (code) => checkInTicket({ eventId, code }),
    onSuccess: () => {
      queryClient.setQueryData<TicketDoorSummary>(doorSummaryKey(eventId), (old) =>
        old ? { ...old, checkedIn: old.checkedIn + 1 } : old,
      );
      void queryClient.invalidateQueries({ queryKey: doorSummaryKey(eventId) });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 403) {
        void queryClient.fetchQuery({ queryKey: PERMISSIONS_KEY, queryFn: getMyPermissions, staleTime: 0 });
      }
    },
  });
}
