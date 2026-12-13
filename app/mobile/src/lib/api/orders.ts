import { OrderSchema, type Order, type PlaceOrderRequest } from '@bar/contracts';
import { apiClient } from './client';
import { fetchMockOrder, placeMockOrder } from '../../mocks/orders';

/** Per-request only (not on the shared client): a timeout becomes ApiError 0 NETWORK_ERROR → retry with the same key. */
export const PLACE_ORDER_TIMEOUT_MS = 15_000;

/** `GET /orders/:id` — the whole order with every ticket (`orders:read`). */
export async function getOrder(id: string): Promise<Order> {
  if (process.env.EXPO_PUBLIC_USE_MOCKS === '1') {
    return fetchMockOrder(id);
  }
  const data = await apiClient.get(`/orders/${id}`);
  return OrderSchema.parse(data);
}

/** `POST /visits/:visitId/orders`. Always sends the key — without it the server skips idempotency. */
export async function placeOrder(visitId: string, body: PlaceOrderRequest, key: string): Promise<Order> {
  if (process.env.EXPO_PUBLIC_USE_MOCKS === '1') return placeMockOrder(visitId, body, key);
  const data = await apiClient.post(`/visits/${visitId}/orders`, body, {
    headers: { 'Idempotency-Key': key },
    timeout: PLACE_ORDER_TIMEOUT_MS,
  });
  return OrderSchema.parse(data);
}
