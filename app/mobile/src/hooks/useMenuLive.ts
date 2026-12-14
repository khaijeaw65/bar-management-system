import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { MenuItem } from '@bar/contracts';
import { unavailableCartLines } from '../lib/order/cart';
import type { VisitCart } from '../lib/order/cart-store';
import { subscribeStaffEvents } from '../lib/realtime/socket';
import { realtimeEnabled } from './useStaffRealtime';

/** The open menu refetches this often even without an event (DR-010 rule 12). */
const MENU_REFETCH_MS = 60_000;

/**
 * Keeps the open menu current (CD-14 §9) and voids cart lines that can no longer be ordered.
 * Events are refetch signals only — the list always comes from the refetch.
 */
export function useMenuLive(items: readonly MenuItem[], cart: VisitCart): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const refetchItems = () => void queryClient.invalidateQueries({ queryKey: ['menu', 'items'] });
    const refetchMenu = () => void queryClient.invalidateQueries({ queryKey: ['menu'] });
    const timer = setInterval(refetchItems, MENU_REFETCH_MS);
    // The tabs layout owns connect / disconnect; in mock mode there is no socket to listen to.
    const unsubscribe = realtimeEnabled()
      ? subscribeStaffEvents({
          onMenuAvailabilityChanged: refetchItems,
          onMenuChanged: refetchMenu,
          onReconnect: refetchMenu,
        })
      : null;
    return () => {
      clearInterval(timer);
      unsubscribe?.();
    };
  }, [queryClient]);

  // Also on cart changes: a line can be added from a sheet opened before the sell-out.
  // A locked cart is left alone — a retry must carry the same cart, and the server re-checks it.
  const { lines, locked, dispatch } = cart;
  useEffect(() => {
    if (locked) return;
    const unavailable = unavailableCartLines(lines, items);
    if (unavailable.length > 0) dispatch({ type: 'markUnavailable', lines: unavailable });
  }, [items, lines, locked, dispatch]);
}
