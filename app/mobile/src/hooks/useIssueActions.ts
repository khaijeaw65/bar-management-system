import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useToast } from 'heroui-native';
import type { FlagIssueRequest, Order, ResolveIssueRequest, Ticket, TicketList } from '@bar/contracts';
import { flagTicketIssue, resolveTicketIssue } from '../lib/api/tickets';
import { handleActionError, replaceTicket } from './useTicketAction';
import { QUEUE_KEY } from './useTicketQueue';
import { orderKey } from './useTicketDetail';

/** The server's ticket wins in both caches detail can read from (queue first, then the order). */
function patchTicket(qc: QueryClient, updated: Ticket): void {
  qc.setQueryData<TicketList>(QUEUE_KEY, (old) => (old ? replaceTicket(old, updated) : old));
  qc.setQueryData<Order>(orderKey(updated.orderId), (old) =>
    old ? { ...old, tickets: old.tickets.map((t) => (t.id === updated.id ? updated : t)) } : old,
  );
}

/** Report an issue and resolve it (J2): same conflict / network / 403 Toasts as the card step (M3). */
export function useIssueActions(ticketId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const onError = (error: Error) => handleActionError(queryClient, toast.show, error, ticketId, null);

  const flag = useMutation<Ticket, Error, FlagIssueRequest>({
    mutationFn: (body) => flagTicketIssue(ticketId, body),
    onSuccess: (updated) => patchTicket(queryClient, updated),
    onError,
  });
  const resolve = useMutation<Ticket, Error, ResolveIssueRequest>({
    mutationFn: (body) => resolveTicketIssue(ticketId, body),
    onSuccess: (updated) => patchTicket(queryClient, updated),
    onError,
  });
  return { flag, resolve };
}
