import type { NotificationResponse } from 'expo-notifications';
import { getOrder } from '../api/orders';
import { routeForPush } from './route-for-push';

interface PushRouter {
  push: (href: { pathname: '/ticket/[ticketId]'; params: { ticketId: string; orderId: string } }) => void;
  navigate: (href: '/(tabs)/orders' | { pathname: '/(tabs)/tables'; params: { seatId: string } }) => void;
}

/** A tapped push (warm or cold start) → the order's first open ticket, the seat's sheet, or the orders tab. */
export async function handlePushResponse(response: NotificationResponse, router: PushRouter): Promise<void> {
  const route = routeForPush(response.notification.request.content.data);
  if (route.kind === 'seat') {
    router.navigate({ pathname: '/(tabs)/tables', params: { seatId: route.seatId } });
    return;
  }
  if (route.kind === 'order') {
    try {
      const order = await getOrder(route.orderId);
      const ticket = order.tickets.find((t) => t.status !== 'sent');
      if (ticket) {
        router.push({ pathname: '/ticket/[ticketId]', params: { ticketId: ticket.id, orderId: route.orderId } });
        return;
      }
    } catch (error) {
      console.warn('push tap: order fetch failed', error);
    }
  }
  router.navigate('/(tabs)/orders');
}
