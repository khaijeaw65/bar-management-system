import { useQuery } from '@tanstack/react-query';
import type { Ticket } from '@bar/contracts';
import { getOrder } from '../lib/api/orders';
import { getTicketQueue } from '../lib/api/tickets';
import { splitOrderIds } from '../lib/tickets/seat-line';
import { QUEUE_KEY } from './useTicketQueue';

export const orderKey = (id: string) => ['orders', 'detail', id] as const;

export interface TicketDetail {
  ticket: Ticket | undefined;
  /** The order has more than one station ticket → the seat line names the station (R18; the charge ticket has none). */
  isSplit: boolean;
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
}

/**
 * Detail reads the queue cache first, so it follows live refetches — `enabled: false` subscribes to
 * that cache without ever fetching the queue itself (brief §2 Data). A ticket the cache does not hold
 * (just sent, opened from the table summary, gone from the queue while open) comes from
 * `GET /orders/:orderId`, once.
 */
export function useTicketDetail(ticketId: string, orderId: string): TicketDetail {
  const queue = useQuery({ queryKey: QUEUE_KEY, queryFn: getTicketQueue, enabled: false });
  const fromQueue = queue.data?.items.find((t) => t.id === ticketId);
  const order = useQuery({
    queryKey: orderKey(orderId),
    queryFn: () => getOrder(orderId),
    enabled: !fromQueue,
  });
  const fromOrder = order.data?.tickets.find((t) => t.id === ticketId);
  const ticket = fromQueue ?? fromOrder;
  const notFound = order.isSuccess && !fromOrder;
  const isError = !ticket && (order.isError || notFound);
  const isSplit =
    fromQueue && queue.data
      ? splitOrderIds(queue.data.items).has(orderId)
      : order.data !== undefined && order.data.tickets.filter((t) => t.station !== null).length > 1;

  return {
    ticket,
    isSplit,
    isLoading: !ticket && !isError,
    isError,
    retry: () => void order.refetch(),
  };
}
