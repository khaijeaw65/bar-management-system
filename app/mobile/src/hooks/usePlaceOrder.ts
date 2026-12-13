import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import type { Order } from '@bar/contracts';
import { placeOrder } from '../lib/api/orders';
import { canSend, toPlaceOrderRequest } from '../lib/order/cart';
import { useVisitCart, type VisitCart } from '../lib/order/cart-store';
import { toSendFailure } from '../lib/order/send-failure';
import { PERMISSIONS_KEY, useMyPermissions } from './useMyPermissions';
import { QUEUE_KEY } from './useTicketQueue';
import { VISIT_TICKETS_PREFIX } from './useTables';

export interface SentOrder {
  order: Order;
  /** Item count (quantity sum) captured before the cart was cleared. */
  count: number;
}

export interface PlaceOrder {
  send: () => void;
  isPending: boolean;
}

/**
 * Safe send (brief §2): one request in flight per visit (ref guard — three taps in one tick send once),
 * key = the cart's key or a new one, kept for an ambiguous retry. The cart store outlives the route, so a 201 that
 * lands after the waiter left still clears the cart; `onSent` (navigate + Toast) runs only while mounted (C7).
 */
export function usePlaceOrder(visitId: string, onSent?: (sent: SentOrder) => void): PlaceOrder {
  const cart = useVisitCart(visitId);
  const queryClient = useQueryClient();
  const permissions = useMyPermissions();
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const latest = useRef<VisitCart>(cart);
  const onSentRef = useRef(onSent);
  const [forbiddenAt, setForbiddenAt] = useState(0);

  useEffect(() => {
    latest.current = cart;
    onSentRef.current = onSent;
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // 403: send stays off until a permissions refetch after the failure says orders:create again.
  const forbidden = cart.state.failure?.kind === 'forbidden';
  const { dispatch } = cart;
  const regained =
    permissions.dataUpdatedAt > forbiddenAt && permissions.data?.permissions.includes('orders:create') === true;
  useEffect(() => {
    if (forbidden && regained) dispatch({ type: 'clearFailure' });
  }, [forbidden, regained, dispatch]);

  const send = useCallback(() => {
    const current = latest.current;
    if (inFlight.current || !canSend(current.state)) return;
    inFlight.current = true;
    const key = current.state.idempotencyKey ?? Crypto.randomUUID();
    const count = current.summary.count;
    const body = toPlaceOrderRequest(current.state);
    current.dispatch({ type: 'sendStart', key });
    placeOrder(visitId, body, key)
      .then((order) => {
        current.dispatch({ type: 'reset' });
        void queryClient.invalidateQueries({ queryKey: QUEUE_KEY });
        void queryClient.invalidateQueries({ queryKey: VISIT_TICKETS_PREFIX });
        if (mounted.current) onSentRef.current?.({ order, count });
      })
      .catch((error: unknown) => {
        const { failure, dropKey } = toSendFailure(error);
        current.dispatch({ type: 'sendFailed', failure, dropKey });
        if (failure.kind === 'forbidden') {
          setForbiddenAt(Date.now());
          void queryClient.invalidateQueries({ queryKey: PERMISSIONS_KEY });
        }
      })
      .finally(() => {
        inFlight.current = false;
      });
  }, [visitId, queryClient]);

  return { send, isPending: cart.state.sending };
}
