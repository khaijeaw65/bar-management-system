import { routeForPush } from '../../../lib/push/route-for-push';

const id = '11111111-1111-4111-8111-111111111111';

describe('routeForPush (AC-5)', () => {
  it('order → the order, whose first open ticket is opened by the caller', () => {
    expect(routeForPush({ notificationId: id, type: 'order_new', refType: 'order', refId: id })).toEqual({
      kind: 'order',
      orderId: id,
    });
  });

  it('table_seat → the tables tab with that seat', () => {
    expect(routeForPush({ type: 'call_staff', refType: 'table_seat', refId: id })).toEqual({
      kind: 'seat',
      seatId: id,
    });
  });

  it('unknown refType, a bad id or garbage → the orders tab', () => {
    expect(routeForPush({ refType: 'stock_item', refId: id })).toEqual({ kind: 'orders' });
    expect(routeForPush({ refType: 'order', refId: 'not-a-uuid' })).toEqual({ kind: 'orders' });
    expect(routeForPush({ refType: 'order' })).toEqual({ kind: 'orders' });
    expect(routeForPush(null)).toEqual({ kind: 'orders' });
    expect(routeForPush('x')).toEqual({ kind: 'orders' });
  });
});
