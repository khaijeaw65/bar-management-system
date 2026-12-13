import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useToast } from 'heroui-native';
import {
  MenuAvailabilityChangedPayloadSchema,
  OrderCreatedPayloadSchema,
  TABLE_STAFF_CALL_CLEARED,
  type TicketList,
} from '@bar/contracts';
import {
  connectStaffSocket,
  disconnectStaffSocket,
  ensureStaffSocketConnected,
  subscribeStaffEvents,
} from '../lib/realtime/socket';
import { markNewOrder, resetNewOrders } from '../lib/realtime/new-orders';
import { getSession } from '../lib/auth/session';
import { resetAckedHere } from '../lib/tables/acked-here';
import { activeLineCount, newOrderToast } from '../lib/tickets/copy';
import { changeNotices, soldOutNotices, type ChangeNotice } from '../lib/tickets/change-notices';
import { QUEUE_KEY } from './useTicketQueue';
import { useTablesRefetch } from './useTablesRefetch';
import { VISIT_TICKETS_PREFIX } from './useTables';
import { useCallCleared } from './useCallCleared';

const isQueueKey = (key: readonly unknown[]) => key.length === QUEUE_KEY.length && key.every((k, i) => k === QUEUE_KEY[i]);

/**
 * R12 call site (brief §2): every successful queue update — event refetch, pull-to-refresh, retry,
 * or the phone's own `setQueryData` — moves the baseline; the first is baseline only. The phone's own
 * writes never notify: substituting an escalated ticket here must not read as "POS แก้ … แล้ว".
 */
function usePosFixedNotices(queryClient: QueryClient, show: (notice: ChangeNotice) => void): void {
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
      changeNotices(before, next).forEach(show);
    });
  }, [queryClient, show]);
}

export function realtimeEnabled(): boolean {
  return process.env.EXPO_PUBLIC_USE_MOCKS !== '1';
}

/**
 * Live queue for the signed-in area (mounted by the tabs layout). Events only notify:
 * every event refetches the queue — no cache patching from payloads (brief §7).
 */
export function useStaffRealtime(): void {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const showRef = useRef(toast.show);
  useEffect(() => {
    showRef.current = toast.show;
  }, [toast.show]);

  const showNotice = useCallback((notice: ChangeNotice) => showRef.current(notice), []);
  usePosFixedNotices(queryClient, showNotice);

  const refetchTables = useTablesRefetch();
  const onCallCleared = useCallCleared();

  useEffect(() => {
    if (!realtimeEnabled()) return undefined;
    // An open table summary (['tickets','visit',id]) follows the same ticket changes as the queue.
    const refetchQueue = () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: QUEUE_KEY }),
        queryClient.invalidateQueries({ queryKey: VISIT_TICKETS_PREFIX }),
      ]);

    const unsubscribe = subscribeStaffEvents({
      onOrderCreated: (payload) => {
        void refetchQueue();
        refetchTables();
        const order = OrderCreatedPayloadSchema.safeParse(payload);
        if (!order.success) return;
        const [first] = order.data.tickets;
        markNewOrder(order.data.tickets.map((t) => t.id));
        // The sender already got "ส่งออเดอร์ … แล้ว" (BRIEF-075); no session id → Toast shows (harmless).
        const me = getSession()?.id;
        const own = me !== undefined && order.data.createdBy?.staffId === me;
        if (first && !own) {
          showRef.current({ variant: 'default', ...newOrderToast(first.seat.label, activeLineCount(order.data.tickets)) });
        }
      },
      onTicketStatusChanged: () => {
        void refetchQueue();
        refetchTables();
      },
      onTableEvent: (event, payload) => {
        if (event === TABLE_STAFF_CALL_CLEARED) onCallCleared(payload);
        refetchTables();
      },
      onMenuAvailabilityChanged: (payload) => {
        // A sold-out auto-cancels waiting lines (DR-014 #3): refetch, then name them from the payload (H3).
        void refetchQueue();
        const event = MenuAvailabilityChangedPayloadSchema.safeParse(payload);
        if (event.success) soldOutNotices(event.data).forEach(showNotice);
      },
      onReconnect: () => {
        // The echo of an acknowledge made while offline may have been missed.
        resetAckedHere();
        void refetchQueue();
        refetchTables();
      },
    });
    void connectStaffSocket();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') ensureStaffSocketConnected();
    });

    return () => {
      unsubscribe();
      appState.remove();
      disconnectStaffSocket();
      resetNewOrders();
      resetAckedHere();
    };
  }, [queryClient, refetchTables, onCallCleared, showNotice]);
}
