import { useRouter } from 'expo-router';
import { useToast } from 'heroui-native';
import { formatMoney } from '../lib/order/money';
import { requestQueueFilter } from '../lib/realtime/queue-filter-request';
import { orderTag } from '../lib/tickets/copy';
import type { SentOrder } from './usePlaceOrder';

/** Route path of the queue; explicit (not router.back()) because BRIEF-076 adds an entry from the Tables tab. */
export const ORDERS_TAB = '/(tabs)/orders';

/** 201 while the menu is still open: queue on "ใหม่" + Toast (CD-14 J1 E7). */
export function useOrderSent(seat: string | null): (sent: SentOrder) => void {
  const router = useRouter();
  const { toast } = useToast();
  return ({ order, count }) => {
    const label = seat ?? order.tickets[0]?.seat.label ?? null;
    requestQueueFilter('pending');
    router.dismissTo(ORDERS_TAB);
    toast.show({
      variant: 'success',
      label: label ? `ส่งออเดอร์ ${label} แล้ว · ${count} รายการ` : `ส่งออเดอร์แล้ว · ${count} รายการ`,
      description: `${orderTag(order.orderNumber)} · ${formatMoney(order.total)}`,
    });
  };
}
