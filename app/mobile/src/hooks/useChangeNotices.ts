import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from 'heroui-native';
import type { Ticket, TicketList } from '@bar/contracts';
import { changeNotices, departedPending, type ChangeNotice } from '../lib/tickets/change-notices';
import { getOrder } from '../lib/api/orders';
import { orderKey } from './useTicketDetail';
import { QUEUE_KEY } from './useTicketQueue';

const isQueueKey = (key: readonly unknown[]) => key.length === QUEUE_KEY.length && key.every((k, i) => k === QUEUE_KEY[i]);

/**
 * Runs `changeNotices` after every queue refetch (mounted by the tabs layout, alive under detail).
 * Our own cache writes (`setQueryData` after a tap) move the baseline but never notify — the phone
 * does not announce its own change as "POS แก้ … แล้ว". A waiting ticket that left the queue is read
 * from its order first (B2), so a sold-out on its last line still shows.
 */
export function useChangeNotices(): void {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const showRef = useRef(toast.show);
  useEffect(() => {
    showRef.current = toast.show;
  }, [toast.show]);

  useEffect(() => {
    let baseline = queryClient.getQueryData<TicketList>(QUEUE_KEY);
    const show = (notices: ChangeNotice[]) => notices.forEach((n) => showRef.current(n));

    /** B2: a waiting ticket that left the queue is read once from its order to see why it left. */
    const finalStates = (tickets: Ticket[]) =>
      Promise.all(
        tickets.map(async (t) => {
          const order = await queryClient.fetchQuery({ queryKey: orderKey(t.orderId), queryFn: () => getOrder(t.orderId), staleTime: 0 });
          return order.tickets.find((x) => x.id === t.id);
        }),
      );

    return queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success') return;
      if (!isQueueKey(event.query.queryKey)) return;
      const next = queryClient.getQueryData<TicketList>(QUEUE_KEY);
      if (!next) return;
      const before = baseline;
      baseline = next;
      if (event.action.manual) return;
      const departed = departedPending(before, next);
      if (departed.length === 0) {
        show(changeNotices(before, next));
        return;
      }
      void finalStates(departed).then(
        (found) => show(changeNotices(before, next, found.filter((t) => t !== undefined))),
        // The order could not be read: the queue's own notices still show; the departed ticket's
        // sold-out Toast is lost, and its struck line stays visible on detail (WHY: no retry loop).
        () => show(changeNotices(before, next)),
      );
    });
  }, [queryClient]);
}
