import { apiClient } from '../../../lib/api/client';
import { placeOrder, PLACE_ORDER_TIMEOUT_MS } from '../../../lib/api/orders';
import { placeMockOrder } from '../../../mocks/orders';

describe('placeOrder (BRIEF-075 step 3)', () => {
  const originalEnv = process.env.EXPO_PUBLIC_USE_MOCKS;

  afterEach(() => {
    process.env.EXPO_PUBLIC_USE_MOCKS = originalEnv;
    jest.restoreAllMocks();
  });

  it('posts the body with the Idempotency-Key header and a 15 s timeout, and parses the order', async () => {
    process.env.EXPO_PUBLIC_USE_MOCKS = '0';
    const order = await placeMockOrder('aa000000-0000-4000-8000-000000000003', {
      items: [{ variantId: 'f4000001-0000-4000-8000-000000000001', quantity: 1 }],
    }, 'seed-key');
    const post = jest.spyOn(apiClient, 'post').mockResolvedValue(order);
    const body = { items: [{ variantId: 'f4000001-0000-4000-8000-000000000001', quantity: 1 }] };

    await expect(placeOrder(order.visitId, body, 'key-1')).resolves.toEqual(order);
    expect(post).toHaveBeenCalledWith(`/visits/${order.visitId}/orders`, body, {
      headers: { 'Idempotency-Key': 'key-1' },
      timeout: PLACE_ORDER_TIMEOUT_MS,
    });
    expect(PLACE_ORDER_TIMEOUT_MS).toBe(15000);
  });
});
