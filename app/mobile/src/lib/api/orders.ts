import { OrderSchema, type Order } from '@bar/contracts';
import { apiClient } from './client';
import { fetchMockOrder } from '../../mocks/orders';

/** `GET /orders/:id` — the whole order with every ticket (`orders:read`). */
export async function getOrder(id: string): Promise<Order> {
  if (process.env.EXPO_PUBLIC_USE_MOCKS === '1') {
    return fetchMockOrder(id);
  }
  const data = await apiClient.get(`/orders/${id}`);
  return OrderSchema.parse(data);
}
