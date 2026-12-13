import { OrderSchema } from '@bar/contracts';
import { ApiError } from '../../lib/api/client';
import { placeMockOrder, resetMockOrders, setMockPlaceOrderError, type MockPlaceOrderError } from '../../mocks/orders';

const VISIT = 'aa000000-0000-4000-8000-000000000003';
const BEER = 'f4000001-0000-4000-8000-000000000001';
const body = { items: [{ variantId: BEER, quantity: 2 }] };

describe('place-order mock (BRIEF-075 AC-8)', () => {
  beforeEach(resetMockOrders);

  it('returns a schema-valid order priced from the menu; a replayed key returns the same order', async () => {
    const order = await placeMockOrder(VISIT, body, 'key-1');
    expect(OrderSchema.safeParse(order).success).toBe(true);
    expect(order.total).toBe('240.00');
    expect(await placeMockOrder(VISIT, body, 'key-1')).toBe(order);
    expect((await placeMockOrder(VISIT, body, 'key-2')).orderNumber).toBe(order.orderNumber + 1);
  });

  it.each<[MockPlaceOrderError, number, string]>([
    ['network', 0, 'NETWORK_ERROR'],
    ['sold_out', 409, 'ITEM_UNAVAILABLE'],
    ['out_of_window', 409, 'ITEM_UNAVAILABLE'],
    ['closed', 409, 'INVALID_STATE_TRANSITION'],
    ['forbidden', 403, 'FORBIDDEN'],
    ['validation', 400, 'VALIDATION_ERROR'],
  ])('can return %s', async (error, status, code) => {
    setMockPlaceOrderError(error);
    const failure: unknown = await placeMockOrder(VISIT, body, 'key-1').catch((err: unknown) => err);
    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({ status, code });
  });

  it('unavailable errors name the line and reason', async () => {
    setMockPlaceOrderError('sold_out');
    const failure: unknown = await placeMockOrder(VISIT, body, 'key-1').catch((err: unknown) => err);
    expect(failure).toMatchObject({ data: { details: [{ variantId: BEER, reason: 'sold_out' }] } });
  });
});
