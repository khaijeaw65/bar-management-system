import { useQuery } from '@tanstack/react-query';
import type { Ticket } from '@bar/contracts';
import { getOrder } from '../lib/api/orders';
import { splitOrderIds } from '../lib/tickets/seat-line';
import { useTicketQueue } from './useTicketQueue';

export const orderKey = (id: string) => ['orders', 'order', id] as const;

export interface TicketDetail {
  ticket: Ticket | undefined;
  /** The order shows as more than one ticket → the seat line names the station (R18). */
  isSplit: boolean;
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
}

/**
 * Detail reads the queue cache first, so it follows live refetches. A ticket the queue does not
 * hold (just sent, opened from a push) comes from `GET /orders/:orderId` — fetched only once the
 * queue has answered without it.
 */
export function useTicketDetail(ticketId: string, orderId: string): TicketDetail {
  const queue = useTicketQueue();
  const fromQueue = queue.data?.items.find((t) => t.id === ticketId);
  const order = useQuery({
    queryKey: orderKey(orderId),
    queryFn: () => getOrder(orderId),
    enabled: !fromQueue && !queue.isLoading,
  });
  const fromOrder = order.data?.tickets.find((t) => t.id === ticketId);
  const ticket = fromQueue ?? fromOrder;
  const notFound = order.isSuccess && !fromOrder;
  const isError = !ticket && (order.isError || notFound);
  const isSplit =
    fromQueue && queue.data
      ? splitOrderIds(queue.data.items).has(orderId)
      : order.data !== undefined && order.data.tickets.length > 1;

  return {
    ticket,
    isSplit,
    isLoading: !ticket && !isError,
    isError,
    retry: () => void order.refetch(),
  };
}
