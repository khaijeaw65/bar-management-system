import { useCanCreateOrders } from '../../hooks/useMyPermissions';
import { OrderFab } from './OrderFab';

/** "+ ออเดอร์" only for staff with orders:create; hidden while loading and on error (BRIEF-074 B1 → 075 C3). */
export function OrderFabGate() {
  return useCanCreateOrders() ? <OrderFab /> : null;
}
