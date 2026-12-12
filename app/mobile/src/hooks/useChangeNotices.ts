import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from 'heroui-native';
import type { TicketList } from '@bar/contracts';
import { changeNotices } from '../lib/tickets/change-notices';
import { QUEUE_KEY } from './useTicketQueue';

const isQueueKey = (key: readonly unknown[]) => key.length === QUEUE_KEY.length && key.every((k, i) => k === QUEUE_KEY[i]);

/**
 * Runs `changeNotices` after every queue refetch (mounted by the tabs layout, alive under detail).
 * Our own cache writes (`setQueryData` after a tap) move the baseline but never notify — the phone
 * does not announce its own change as "POS แก้ … แล้ว".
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
    return queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success') return;
      if (!isQueueKey(event.query.queryKey)) return;
      const next = queryClient.getQueryData<TicketList>(QUEUE_KEY);
      if (!next) return;
      const before = baseline;
      baseline = next;
      if (event.action.manual) return;
      changeNotices(before, next).forEach((n) => showRef.current(n));
    });
  }, [queryClient]);
}
